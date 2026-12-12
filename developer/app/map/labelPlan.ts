import type { Focus } from './focus'
import type { ViewNode } from './view'

/**
 * How much a node's name matters, or null when it is not named: the selected node most, then the root, the domains
 * and the areas (largest first), then the hubs that head the groups of an open area, then the neighbours of the
 * node in focus, then the other parts, where there is room. Faded nodes are never named, so names never pile up
 * behind a focus.
 */
export function labelPriority(
  node: ViewNode,
  focus: Focus | null,
  selected: string | null,
): number | null {
  if (node.id === selected) return 10_000
  if (focus && !focus.nodes.has(node.id)) return null
  if (node.level === 'root') return 9_000
  if (node.level === 'module') return 8_000
  if (node.level === 'cluster') return 5_000 + node.size
  if (focus) return 1_000 + node.radius
  if (node.hub) return 3_000 + node.radius
  return 100 + node.radius
}

/**
 * A name that must be shown even with no free room: the selected node, a lit neighbour of a selected part and the
 * root (unless something else is in focus). A domain's name, like an area's, gives way where it has no clear place, so it is never forced against another. An area's name is never forced over another: it gives way where there is no free spot, until
 * the reader zooms in.
 */
export function labelRequired(node: ViewNode, focus: Focus | null, selected: string | null) {
  if (node.id === selected) return true
  // around a selected part every lit neighbour is named; around a picked hub what it holds gives way where there is
  // no clear place, so two of those names are never forced against each other
  if (focus) return focus.nodes.has(node.id) && (selected?.startsWith('p') ?? false)
  // a domain's name, like an area's, gives way where it has no clear place (the domain chips name every domain)
  return node.level === 'root'
}

export type Box = { x: number; y: number; w: number; h: number }

/** Where a name may go; a far one is joined to its node by a short leader line. */
export type Spot = Box & { leader: boolean }

/**
 * The places tried, in order, for a name `w` wide and `h` tall beside a node of radius `r` at (`x`, `y`): below,
 * above, right, left, then the four corners beside it, then the four sides a little further out, twice, with a
 * short leader line. Given `away` (an angle pointing away from the node's parent), the side facing straight at the
 * parent is left out and each group starts with the one facing away; with `prefer` 'flank', the corners on the
 * parent's side come first.
 */
export function labelSpots(
  x: number,
  y: number,
  r: number,
  w: number,
  h: number,
  gap: number,
  away?: number,
  prefer: 'away' | 'flank' = 'away',
): Spot[] {
  // with a direction away from the node's parent: the side facing straight at the parent is never offered (the name
  // would lie across the line to it); the rest start with those facing away, or, for a hub whose fan of lines runs
  // outward ('flank'), with the corners on the parent's side, clear of both the line in and the fan out
  const toward = (dx: number, dy: number) =>
    away === undefined ? 0 : -(Math.cos(away) * dx + Math.sin(away) * dy) / Math.hypot(dx, dy)
  const rank = (dx: number, dy: number) => {
    const t = toward(dx, dy)
    return prefer === 'flank' && dx !== 0 && dy !== 0 ? Math.abs(t - 0.7) - 2 : t
  }
  const order = <T extends { dx: number; dy: number }>(list: T[]) =>
    away === undefined
      ? list
      : list
          .filter((s) => toward(s.dx, s.dy) < 0.9)
          .sort((a, b) => rank(a.dx, a.dy) - rank(b.dx, b.dy))
  const ring = (d: number, leader: boolean): Spot[] =>
    order([
      { dx: 0, dy: 1, x: x - w / 2, y: y + r + d },
      { dx: 0, dy: -1, x: x - w / 2, y: y - r - d - h },
      { dx: 1, dy: 0, x: x + r + d, y: y - h / 2 },
      { dx: -1, dy: 0, x: x - r - d - w, y: y - h / 2 },
    ]).map((s) => ({ x: s.x, y: s.y, w, h, leader }))
  // the corners: the name's near corner just off the node's, below right, below left, above right, above left
  const lean = r * 0.7 + gap
  const corners: Spot[] = order([
    { dx: 1, dy: 1, x: x + lean, y: y + lean },
    { dx: -1, dy: 1, x: x - lean - w, y: y + lean },
    { dx: 1, dy: -1, x: x + lean, y: y - lean - h },
    { dx: -1, dy: -1, x: x - lean - w, y: y - lean - h },
  ]).map((s) => ({ x: s.x, y: s.y, w, h, leader: false }))
  if (prefer === 'flank')
    return [
      ...corners,
      ...ring(gap, false),
      ...ring(gap + h * 1.2, true),
      ...ring(gap + h * 2.4, true),
    ]
  return [
    ...ring(gap, false),
    ...corners,
    ...ring(gap + h * 1.2, true),
    ...ring(gap + h * 2.4, true),
  ]
}

export type LabelCandidate = {
  id: string
  priority: number
  required: boolean
  spots: Spot[]
}

const overlapArea = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/** The share of a name's box that may be covered and still count as free: rounding, never a real overlap. */
const COVER_EPSILON = 1e-6

/** Room kept between a name and the edge of the drawing, in CSS pixels, so a name never touches a sheet or a bar. */
export const LABEL_EDGE = 8

/** Room kept between a name and the drawing's left and right edges, in CSS pixels: clear of their fade (`map.css`). */
export const LABEL_SIDE = 32

/** `box` shrunk by `dx` at the left and right and `dy` at the top and bottom (`dx` on every side by default). */
export const inset = (box: Box, dx: number, dy = dx): Box => ({
  x: box.x + dx,
  y: box.y + dy,
  w: Math.max(0, box.w - 2 * dx),
  h: Math.max(0, box.h - 2 * dy),
})

/** How much of `box` lies outside `bounds`. */
const outside = (box: Box, bounds: Box | undefined) =>
  bounds ? box.w * box.h - overlapArea(box, bounds) : 0

/**
 * Where each name goes: the most important first, at the first of its spots that covers no name already placed,
 * no other node and stays on screen (`bounds`). A required name with no free spot takes the one that covers
 * least; an optional one is left out rather than drawn over another, and never takes a spot with a leader line.
 * With a `memory` (the spot each name took last time), a name keeps its side while that side stays free and its
 * first side stays taken, unless it had a leader line and a spot beside its node is free now, so names do not jump
 * between frames.
 */
export function placeLabels(
  candidates: readonly LabelCandidate[],
  nodes: readonly (Box & { id: string })[],
  bounds?: Box,
  memory?: Map<string, number>,
): Map<string, Spot> {
  const placed: Box[] = []
  const out = new Map<string, Spot>()
  for (const c of [...candidates].sort((a, b) => b.priority - a.priority)) {
    const cost = (spot: Spot) =>
      outside(spot, bounds) * 40 +
      // a name's height clear at either end of another name on its line, so two names never read as one
      placed.reduce(
        (sum, box) =>
          sum + overlapArea({ x: box.x - spot.h, y: box.y, w: box.w + spot.h * 2, h: box.h }, spot),
        0,
      ) +
      nodes.reduce((sum, n) => sum + (n.id === c.id ? 0 : overlapArea(n, spot)), 0)
    // a cover within rounding (fractional graph units leave about 1e-9) is no cover
    const covers = (spot: Spot) => {
      const raw = cost(spot)
      return raw < COVER_EPSILON * spot.w * spot.h ? 0 : raw
    }
    let best = -1
    let least = Infinity
    for (let i = 0; i < c.spots.length && least > 0; i++) {
      // only a name that must show may stand out on a leader line; any other sits beside its node or waits
      if (c.spots[i].leader && !c.required) continue
      const covered = covers(c.spots[i])
      if (covered < least) [least, best] = [covered, i]
    }
    // the first side wins back as soon as it is free; between the others the name keeps the side it had
    const last = memory?.get(c.id)
    const kept = last === undefined ? undefined : c.spots[last]
    if (
      kept &&
      best > 0 &&
      least === 0 &&
      (!kept.leader || c.spots[best].leader) &&
      covers(kept) === 0
    )
      best = last as number
    if (best < 0 || (least > 0 && !c.required)) {
      memory?.delete(c.id)
      continue
    }
    memory?.set(c.id, best)
    placed.push(c.spots[best])
    out.set(c.id, c.spots[best])
  }
  return out
}
