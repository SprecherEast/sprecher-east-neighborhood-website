import type { Focus } from './focus'
import type { ViewNode } from './view'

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
  const ids = focus && focus.nodes.has(id) ? focus.nodes : new Set([id])
  return { ids, close: node?.level === 'part' || id.startsWith('p') }
}
