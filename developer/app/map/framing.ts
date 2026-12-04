import type { Focus } from './focus'
import type { ViewNode } from './view'

/** The most neighbours the camera frames with a part, the nearest ones (a hub with a hundred links is not fitted whole). */
export const NEAREST_FRAMED = 24

/**
 * What the camera frames for the node `id`: the root, the whole map; an open area with its own parts and its
 * domain, close up, so they spread across the screen and their names have room; a part with its direct neighbours,
 * close up; any other hub with what it is joined to, at the overview's zoom; a node with nothing lit around it,
 * alone.
 */
export function framedNodes(
  nodes: readonly ViewNode[],
  focus: Focus | null,
  id: string,
): { ids: ReadonlySet<string>; close: boolean } {
  const node = nodes.find((n) => n.id === id)
  if (node?.level === 'root') return { ids: new Set(nodes.map((n) => n.id)), close: false }
  if (node?.level === 'cluster' && !node.collapsed) {
    // its own parts, and its domain, so the domain is on screen and keeps its name
    const own = nodes.filter(
      (n) =>
        (n.cluster === node.cluster && n.level !== 'module') ||
        (n.level === 'module' && n.module === node.module),
    )
    if (own.length > 1) return { ids: new Set(own.map((n) => n.id)), close: true }
  }
  const ids = nearest(nodes, focus && focus.nodes.has(id) ? focus.nodes : new Set([id]), node)
  return { ids, close: node?.level === 'part' || id.startsWith('p') }
}

/** The node itself and at most `NEAREST_FRAMED` of the others of `ids`, the closest to it. */
function nearest(
  nodes: readonly ViewNode[],
  ids: ReadonlySet<string>,
  node: ViewNode | undefined,
): ReadonlySet<string> {
  if (!node || ids.size <= NEAREST_FRAMED + 1) return ids
  const away = (n: ViewNode) => Math.hypot((n.x ?? 0) - (node.x ?? 0), (n.y ?? 0) - (node.y ?? 0))
  const near = nodes
    .filter((n) => n.id !== node.id && ids.has(n.id))
    .sort((a, b) => away(a) - away(b))
    .slice(0, NEAREST_FRAMED)
  return new Set([node.id, ...near.map((n) => n.id)])
}
