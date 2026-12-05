/**
 * The eight groups as nodes (#1705, decision 0026 sections 1.2 and 1.6). The site contains the
 * groups, each group its areas. A part that hangs straight off the site is moved under the group
 * `classify` gives its path, and every other part takes the group of the part that holds it, so a
 * part and its parent can never be in two groups. Pure.
 */
import { GROUPS, classify } from '../architecture/model.mjs'
import { makeEdge, makeNode, nodeId } from './graph.mjs'

/** The record that defines the groups: the path every group node opens. */
export const GROUPS_RECORD = 'docs/architecture/decisions/0026-architecture-model.md'

export const groupNodeId = (key) => nodeId('architecture-group', key)

/** The group of a folder: of what it holds (`classify` knows folders only as the path of a file inside). */
export const groupOfFolder = (folder) => classify(`${folder}/`).group ?? ''

/**
 * The group of a file or a folder, or ''. Asked as a folder first, because a row such as the platform
 * index matches only files and would take a folder's own path (`src/platform/ui`) for one; a file path
 * matches no folder row, so it falls through to the file rules.
 */
export const groupOfPath = (path) => groupOfFolder(path) || (classify(path).group ?? '')

/**
 * The parts with the eight group nodes added and every part placed: `{ nodes, edges }` of each part
 * keep their own order, and a last part holds the group nodes, each with its `rank` (its place in
 * `GROUPS`, the order of the record, since the graph sorts nodes by id), and the site's edges to them. A part
 * with no group is left with none, and the scan then fails on it.
 */
export function placeInGroups(parts, siteId) {
  const byId = new Map(parts.flatMap((part) => part.nodes).map((node) => [node.id, node]))
  const parentOf = new Map()
  for (const edge of parts.flatMap((part) => part.edges)) {
    if (edge.type === 'contains') parentOf.set(edge.to, edge.from)
  }
  const found = new Map()
  const groupOf = (id, seen = new Set()) => {
    if (found.has(id)) return found.get(id)
    const node = byId.get(id)
    if (!node || seen.has(id)) return ''
    const parent = parentOf.get(id)
    const key =
      node.group ||
      (parent && parent !== siteId ? groupOf(parent, seen.add(id)) : groupOfPath(node.path))
    found.set(id, key)
    return key
  }
  const placed = parts.map((part) => ({
    ...part,
    nodes: part.nodes.map((node) => ({ ...node, group: groupOf(node.id) })),
    edges: part.edges.map((edge) => {
      const key = edge.type === 'contains' && edge.from === siteId ? groupOf(edge.to) : ''
      return key ? { ...edge, from: groupNodeId(key) } : edge
    }),
  }))
  const own = {
    nodes: GROUPS.map((group, rank) =>
      makeNode({
        id: groupNodeId(group.key),
        type: 'architecture-group',
        name: group.name,
        summary: group.purpose,
        path: GROUPS_RECORD,
        group: group.key,
        rank,
      }),
    ),
    edges: GROUPS.map((group) =>
      makeEdge({ from: siteId, to: groupNodeId(group.key), type: 'contains' }),
    ),
  }
  return [...placed, own]
}
