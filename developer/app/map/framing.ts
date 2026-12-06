import { endId, type ViewLink, type ViewNode } from './view'

/** The most others the camera frames with a part, the nearest ones (a hub with a hundred links is not fitted whole). */
export const NEAREST_FRAMED = 24

/**
 * What the camera frames for the node `id`, as the agreed spec has it: the node, its tree children and its
 * neighbours along its other lines, and of those others at most the `NEAREST_FRAMED` nearest to it.
 */
export function framedNodes(
  nodes: readonly ViewNode[],
  links: readonly ViewLink[],
  id: string,
): ReadonlySet<string> {
  const node = nodes.find((n) => n.id === id)
  const drawn = new Set(nodes.map((n) => n.id))
  const set = new Set<string>()
  // MOCKUP (#1708): an opened node is framed with what it opened alone, whatever layers are on; the lines a layer
  // draws to far groups would otherwise pull the whole map into the frame
  const opened = links.some((l) => l.tree && endId(l.source) === id)
  for (const l of links) {
    const [a, b] = [endId(l.source), endId(l.target)]
    if (l.tree ? a === id : !opened && (a === id || b === id)) set.add(a === id ? b : a)
  }
  const near = [...set].filter((other) => drawn.has(other) && other !== id)
  if (!node) return new Set([id])
  const away = (other: string) => {
    const n = nodes.find((m) => m.id === other)
    return Math.hypot((n?.x ?? 0) - (node.x ?? 0), (n?.y ?? 0) - (node.y ?? 0))
  }
  near.sort((a, b) => away(a) - away(b))
  return new Set([id, ...near.slice(0, NEAREST_FRAMED)])
}
