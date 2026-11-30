import type { Focus } from './focus'
import type { ViewNode } from './view'

/** From this zoom on, with nothing in focus, the parts of an open cluster are named too. */
export const PART_LABEL_ZOOM = 2.4

/**
 * How much a node's name matters, or null when it is not named: the selected part most, then the closed clusters
 * (largest first), then the neighbours of the part in focus, then, close up, the parts of an open cluster. Faded
 * nodes are never named, so names never pile up behind a focus.
 */
export function labelPriority(
  node: ViewNode,
  focus: Focus | null,
  selected: string | null,
  zoom: number,
): number | null {
  if (node.id === selected) return 10_000
  if (focus && !focus.nodes.has(node.id)) return null
  if (node.part < 0) return 5_000 + node.size
  if (focus) return 1_000 + node.radius
  return zoom >= PART_LABEL_ZOOM ? 100 + node.radius : null
}

export type Box = { x: number; y: number; w: number; h: number }
export type LabelCandidate = { id: string; priority: number; box: Box }

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * Which names are drawn: the most important first, each only where it covers no name already placed and no node
 * (other than its own). A name that has no room is left out rather than drawn over another; the most important
 * one (the selected part) is always named.
 */
export function placeLabels(
  candidates: readonly LabelCandidate[],
  nodes: readonly (Box & { id: string })[],
): Set<string> {
  const placed: Box[] = []
  const out = new Set<string>()
  const ranked = [...candidates].sort((a, b) => b.priority - a.priority)
  ranked.forEach((c, i) => {
    const blocked =
      placed.some((box) => overlaps(box, c.box)) ||
      nodes.some((n) => n.id !== c.id && overlaps(n, c.box))
    if (blocked && i > 0) return
    placed.push(c.box)
    out.add(c.id)
  })
  return out
}
