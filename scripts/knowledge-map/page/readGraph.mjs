/**
 * The page's data reader (#1463): turns the scanner's graph (`docs/knowledge/graph.json`) and the
 * two files `--extras` writes (the change history and the open-issue snapshot) into the one object
 * the page embeds. This replaces the notes-format reader of the sample the page started from.
 *
 * Pure: everything it needs is given, and the clock is the `builtAt` it is handed. A "contains"
 * relationship becomes the node's `parent` (the page draws the tree itself); every other one is kept
 * with its type and layer.
 */
import { REPOSITORY } from '../vocabulary.mjs'
import { edgeLook, humanize, nodeLook } from './style.mjs'

const LABEL_MAX = 80
const BRANCH = 'main'

/** The text a business rule's name holds, as a plain label: no Markdown marks, cut at a word. */
const plain = (text) =>
  text
    .replace(/\*\*|`/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** What the page calls a node: its name, shortened when it is a sentence. */
export function labelOf(node) {
  const text = plain(node.name)
  if (text.length <= LABEL_MAX) return text
  const cut = text.slice(0, LABEL_MAX - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : cut.length)}…`
}

/**
 * The module switch a node belongs to: the scanner's `module` value, or, for a heading that has none,
 * its own id when other nodes name it as their module. The site root and a check belong to none.
 */
export function effectiveModule(node, moduleKeys) {
  if (node.module) return node.module
  return moduleKeys.has(node.id) ? node.id : ''
}

const MODULE_ORDER = ['module', 'platform-area', 'feature', 'group']
const rankOf = (kind) => {
  const i = MODULE_ORDER.indexOf(kind)
  return i === -1 ? MODULE_ORDER.length : i
}

/** Drops what a panel would not show: empty strings and arrays. */
function compact(object) {
  return Object.fromEntries(
    Object.entries(object).filter(
      ([, v]) => !(v === '' || v === undefined || (Array.isArray(v) && v.length === 0)),
    ),
  )
}

function readModules(nodes, nodeById) {
  const counts = new Map()
  for (const n of nodes) if (n.module) counts.set(n.module, (counts.get(n.module) ?? 0) + 1)
  return [...counts]
    .map(([key, count]) => {
      const holder = nodeById.get(key)
      return {
        key,
        label: holder ? holder.label : key,
        kind: holder ? holder.type : 'other',
        count,
      }
    })
    .sort((a, b) => rankOf(a.kind) - rankOf(b.kind) || a.label.localeCompare(b.label))
}

/**
 * `{ meta, nodes, edges }`: everything the page embeds. `history` and `snapshot` are optional (the
 * page says when it has none); `builtAt` is an ISO date-time.
 */
export function buildPageData({ graph, history = null, snapshot = null, builtAt, buildCommand }) {
  const ids = new Set(graph.nodes.map((n) => n.id))
  const parent = new Map()
  const edges = []
  const layerCounts = new Map()
  const typeCounts = new Map()
  for (const e of graph.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) {
      throw new Error(
        `the relationship ${e.from} -> ${e.to} points at a node that is not in the graph`,
      )
    }
    layerCounts.set(e.layer, (layerCounts.get(e.layer) ?? 0) + 1)
    typeCounts.set(e.type, (typeCounts.get(e.type) ?? 0) + 1)
    if (e.type === 'contains') parent.set(e.to, e.from)
    else
      edges.push({ s: e.from, t: e.to, type: e.type, layer: e.layer, count: e.count, via: e.via })
  }

  const moduleKeys = new Set(graph.nodes.map((n) => n.module).filter(Boolean))
  const changes = history?.available ? history.nodes : {}
  const tasks = snapshot?.available ? snapshot.nodes : {}
  const nodes = graph.nodes.map((n) => ({
    // always there: the module switches read it
    module: effectiveModule(n, moduleKeys),
    ...compact({
      id: n.id,
      type: n.type,
      label: labelOf(n),
      name: n.name,
      summary: n.summary,
      path: n.path,
      parent: parent.get(n.id),
      aliases: n.aliases,
      fields: n.fields,
      facts: n.facts,
      watchOuts: n.watchOuts,
      links: n.links,
      change: changes[n.id],
      tasks: tasks[n.id]?.map(({ number, title, url }) => ({ number, title, url })),
    }),
  }))
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const index = new Map(nodes.map((n, i) => [n.id, i]))
  const typeOfNode = new Map()
  for (const n of nodes) typeOfNode.set(n.type, (typeOfNode.get(n.type) ?? 0) + 1)

  const nodeTypes = {}
  for (const [type, count] of typeOfNode) {
    const known = graph.nodeTypes[type] ?? { group: 'product', what: '' }
    nodeTypes[type] = {
      label: humanize(type),
      group: known.group,
      what: known.what,
      count,
      ...nodeLook(type),
    }
  }

  const edgeTypes = {}
  for (const [type, count] of typeCounts) {
    const known = graph.edgeTypes[type] ?? { what: '', layers: [] }
    edgeTypes[type] = { what: known.what, layers: known.layers, count, ...edgeLook(type) }
  }

  const layers = graph.layers.map((l) => ({
    ...l,
    count: layerCounts.get(l.key) ?? 0,
    types: Object.keys(edgeTypes).filter((t) => edgeTypes[t].layers.includes(l.key)),
    // the page opens on the structure alone; every other layer is one click away
    on: l.key === 'structure',
  }))

  const repo = graph.repository ?? REPOSITORY
  return {
    meta: {
      title: 'Sprecher East system map',
      builtAt,
      buildCommand,
      repo: { ...repo, url: `https://github.com/${repo.owner}/${repo.name}`, branch: BRANCH },
      layers,
      modules: readModules(nodes, nodeById),
      nodeTypes,
      edgeTypes,
      history: history?.available
        ? {
            available: true,
            head: history.head,
            commits: history.commits.map((c) => ({
              sha: c.sha,
              date: c.date,
              subject: c.subject,
              nodes: c.nodes.map((id) => index.get(id)).filter((i) => i !== undefined),
            })),
          }
        : {
            available: false,
            reason: history?.reason ?? 'the change history was not read',
            commits: [],
          },
      snapshot: snapshot?.available
        ? { available: true, date: snapshot.date, issues: snapshot.issues }
        : { available: false, reason: snapshot?.reason ?? 'the open issues were not read' },
      stats: { nodes: nodes.length, relationships: graph.edges.length },
    },
    nodes,
    edges,
  }
}
