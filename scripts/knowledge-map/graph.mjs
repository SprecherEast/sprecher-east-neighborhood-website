/**
 * The graph of the system map (#1462): what a node and a relationship are, and how the parts the
 * builders return become one sorted, checked graph. Pure: the same parts always give the same
 * graph, whatever order they arrive in.
 */
import { GROUPS } from '../architecture/model.mjs'
import { joinRules, statusOf } from './lineStatus.mjs'
import { REPOSITORY, layerOf } from './vocabulary.mjs'

/** Version 2: every node has a `group` (one of the architecture model's eight) and sits under its group node. */
export const GRAPH_VERSION = 2

/**
 * The most direct parts any node may hold, whatever its type (the site, which holds only the eight
 * groups, aside). Chosen from what the repository holds: the largest container has 31 parts (the shared
 * Payload code), so 50 leaves room to grow, yet a node that passes it is a burst on a map, and the way
 * out is a nested area, not a higher cap or an exception. The scan fails above it (`NODE-BURST`).
 */
export const MAX_DIRECT_PARTS = 50

/** A node id from its type and a key that is stable across runs (a path, a slug, a name). */
export const nodeId = (type, key) => `${type}:${key}`

const REQUIRED = ['id', 'type', 'name', 'path']

/**
 * A node. `path` is the repository-relative file or folder that opens it. `module` is the id of
 * the module or area it belongs to (for the one-module view). `fields` are rows `{ name, type,
 * required, detail, notes }`, `facts` rows `{ label, value }`, `links` the generated pages and
 * other files that describe it, `watchOuts` plain sentences. `group` is the key of the architecture
 * model's group the node belongs to ('' only until the scan places it, and for the site). `rank`,
 * given only to the group nodes, is their place in the model, and is left out of every other node.
 */
export function makeNode(given) {
  for (const key of REQUIRED) {
    if (!given[key]) throw new Error(`a node needs a ${key}: ${JSON.stringify(given)}`)
  }
  return {
    id: given.id,
    type: given.type,
    name: given.name,
    summary: given.summary ?? '',
    path: given.path,
    module: given.module ?? '',
    group: given.group ?? '',
    aliases: given.aliases ?? [],
    fields: given.fields ?? [],
    facts: given.facts ?? [],
    watchOuts: given.watchOuts ?? [],
    links: given.links ?? [],
    // only the group nodes have a rank: their place in the architecture model, which readers draw them in
    ...(given.rank === undefined ? {} : { rank: given.rank }),
  }
}

/**
 * A relationship. `written: true` marks one a person wrote in a note, whose target may be wrong.
 * `typeOnly` (an import line: every import it stands for is a type) is left out when not given.
 * `rules` and `files` (the dependency rules it breaks, and the files that break them, #1696) only
 * when given; `planned: true` marks a target line that does not exist yet (#1707). The graph turns
 * them into the line's status.
 */
export function makeEdge({
  from,
  to,
  type,
  count = 1,
  via = [],
  written = false,
  typeOnly,
  rules,
  files,
  planned,
}) {
  const edge = { from, to, type, count, via }
  if (typeOnly !== undefined) edge.typeOnly = typeOnly
  if (planned) edge.planned = true
  if (rules?.length > 0) Object.assign(edge, joinRules({ rules, files }))
  return written ? { ...edge, written } : edge
}

/** Orders two strings (or numbers) ascending, for `sort`. */
export const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const byKeys =
  (...keys) =>
  (a, b) => {
    for (const key of keys) {
      const order = compare(a[key], b[key])
      if (order !== 0) return order
    }
    return 0
  }

function checkedNodes(parts, { exists, vocab }, errors) {
  const nodes = new Map()
  for (const node of parts.flatMap((part) => part.nodes)) {
    if (nodes.has(node.id)) {
      errors.push({ rule: 'NODE-DUPLICATE', node: node.id, message: 'two nodes have this id' })
      continue
    }
    nodes.set(node.id, node)
    if (!vocab.nodeTypes[node.type]) {
      errors.push({
        rule: 'NODE-TYPE',
        node: node.id,
        message: `type "${node.type}" is not in the vocabulary`,
      })
    }
    if (!exists(node.path)) {
      errors.push({
        rule: 'NODE-PATH',
        node: node.id,
        message: `path "${node.path}" does not exist`,
      })
    }
  }
  return nodes
}

function checkedEdges(parts, nodes, vocab, errors, gaps) {
  const merged = new Map()
  for (const edge of parts.flatMap((part) => part.edges)) {
    if (!vocab.edgeTypes[edge.type]) {
      errors.push({
        rule: 'EDGE-TYPE',
        node: edge.from,
        message: `relationship type "${edge.type}" is not in the vocabulary`,
      })
      continue
    }
    const missing = [edge.from, edge.to].find((id) => !nodes.has(id))
    if (missing) {
      const message = `${edge.type} "${edge.to}", which is not a node`
      if (edge.written) gaps.push({ kind: 'relationship-target-missing', node: edge.from, message })
      else errors.push({ rule: 'EDGE-TARGET', node: edge.from, message })
      continue
    }
    const key = `${edge.from}\0${edge.to}\0${edge.type}`
    const seen = merged.get(key)
    if (seen) {
      seen.count += edge.count
      // a line is type-only only when every line merged into it says so: a missing flag is "not type-only"
      if (edge.typeOnly !== undefined || seen.typeOnly !== undefined)
        seen.typeOnly = seen.typeOnly === true && edge.typeOnly === true
      seen.via = [...new Set([...seen.via, ...edge.via])].sort()
      // a line is still to build only when every line merged into it is planned
      seen.planned = seen.planned === true && edge.planned === true
      Object.assign(seen, joinRules(seen, edge))
    } else {
      merged.set(key, {
        from: edge.from,
        to: edge.to,
        type: edge.type,
        layer: layerOf({
          type: edge.type,
          fromType: nodes.get(edge.from).type,
          toType: nodes.get(edge.to).type,
        }),
        count: edge.count,
        ...(edge.typeOnly === undefined ? {} : { typeOnly: edge.typeOnly }),
        via: [...new Set(edge.via)].sort(),
        planned: edge.planned === true,
        ...joinRules(edge),
      })
    }
  }
  return [...merged.values()]
    .map(({ rules, files, planned, ...edge }) => ({
      ...edge,
      ...statusOf({ rules, files, planned }),
    }))
    .sort(byKeys('from', 'to', 'type'))
}

/** Every node but the site has exactly one `contains` parent: a node with none, or two, is an error. */
function checkParents(nodes, edges, errors) {
  const parents = new Map()
  for (const edge of edges) {
    if (edge.type === 'contains') parents.set(edge.to, [...(parents.get(edge.to) ?? []), edge.from])
  }
  for (const node of nodes.values()) {
    if (node.type === 'site') continue
    const found = (parents.get(node.id) ?? []).sort()
    if (found.length === 1) continue
    const message =
      found.length === 0
        ? 'has no parent: nothing contains it'
        : `has ${found.length} parents: ${found.join(', ')}`
    errors.push({ rule: 'NODE-PARENT', node: node.id, message })
  }
}

/**
 * Every node but the site is in one of the eight groups and in the group of its parent, and holds no
 * more than `MAX_DIRECT_PARTS` direct parts.
 */
function checkGroups(nodes, edges, errors) {
  const keys = new Set(GROUPS.map((group) => group.key))
  const parentOf = new Map()
  const held = new Map()
  for (const edge of edges) {
    if (edge.type !== 'contains') continue
    parentOf.set(edge.to, edge.from)
    held.set(edge.from, (held.get(edge.from) ?? 0) + 1)
  }
  for (const node of nodes.values()) {
    if (node.type === 'site') continue
    if (!keys.has(node.group)) {
      errors.push({
        rule: 'NODE-GROUP',
        node: node.id,
        message: `group "${node.group}" is not one of the eight groups`,
      })
    } else {
      const parent = nodes.get(parentOf.get(node.id))
      if (parent && parent.type !== 'site' && parent.group !== node.group) {
        errors.push({
          rule: 'NODE-GROUP',
          node: node.id,
          message: `is in group "${node.group}" but its parent ${parent.id} is in "${parent.group}"`,
        })
      }
    }
    const parts = held.get(node.id) ?? 0
    if (parts > MAX_DIRECT_PARTS) {
      errors.push({
        rule: 'NODE-BURST',
        node: node.id,
        message: `holds ${parts} direct parts, more than ${MAX_DIRECT_PARTS}: nest it into areas`,
      })
    }
  }
}

/** The vocabulary the page draws its legend from: each relationship type with the layers it is seen on. */
function legend(vocab, nodes, edges) {
  const edgeTypes = {}
  for (const edge of edges) {
    const entry = (edgeTypes[edge.type] ??= { what: vocab.edgeTypes[edge.type], layers: [] })
    if (!entry.layers.includes(edge.layer)) entry.layers.push(edge.layer)
  }
  for (const entry of Object.values(edgeTypes)) entry.layers.sort()
  const used = new Set(nodes.map((node) => node.type))
  const nodeTypes = Object.fromEntries(
    Object.entries(vocab.nodeTypes).filter(([key]) => used.has(key)),
  )
  return {
    nodeTypes: Object.fromEntries(Object.entries(nodeTypes).sort(([a], [b]) => compare(a, b))),
    edgeTypes: Object.fromEntries(Object.entries(edgeTypes).sort(([a], [b]) => compare(a, b))),
  }
}

/**
 * The graph from the parts `{ nodes, edges, gaps? }`, and the errors that must fail the run: a path
 * that does not exist, a duplicate id, a type outside the vocabulary, a node with no `contains` parent (or
 * two), a node outside the eight groups or in a different group from its parent, a node that
 * holds too many parts, a derived relationship whose end is not a node. A written relationship to a missing node is a gap instead.
 */
export function assemble(parts, { exists, vocab }) {
  const errors = []
  const gaps = parts.flatMap((part) => part.gaps ?? [])
  const nodes = checkedNodes(parts, { exists, vocab }, errors)
  const edges = checkedEdges(parts, nodes, vocab, errors, gaps)
  checkParents(nodes, edges, errors)
  checkGroups(nodes, edges, errors)
  const sortedNodes = [...nodes.values()].sort(byKeys('id'))
  const graph = {
    version: GRAPH_VERSION,
    repository: REPOSITORY,
    layers: vocab.layers,
    ...legend(vocab, sortedNodes, edges),
    nodes: sortedNodes,
    edges,
    gaps: gaps.sort(byKeys('kind', 'node', 'message')),
  }
  return { graph, errors }
}
