import type { MapModel } from './model'
import type { Points } from './arrange'

const RING = 150
/** The room one node needs along its ring, so a crowded ring is drawn wider instead of overlapping */
const SLOT = 30
const TAU = Math.PI * 2

/** Space kept between the edges of two nodes, in world units */
const EDGE_GAP = 18

/** The room a node needs along its ring: a slot, or more for a big node. */
const slotOf = (radii: ArrayLike<number> | undefined, i: number) =>
  radii ? Math.max(SLOT, radii[i] * 2 + EDGE_GAP) : SLOT

/** The order the shown nodes are reached from the roots, parents before their children. */
function shownOrder(model: MapModel, shown: readonly boolean[]): number[] {
  const order: number[] = []
  const stack = model.nodes.flatMap((_, i) => (model.parent[i] === -1 && shown[i] ? [i] : []))
  for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
    order.push(at)
    for (const child of model.children[at]) if (shown[child]) stack.push(child)
  }
  return order
}

/**
 * The room each node's wedge needs: its own slot, or the room of its shown children if that is more. Without radii
 * every node needs one slot, so this is the number of leaves under it.
 */
function roomOf(
  model: MapModel,
  shown: readonly boolean[],
  radii: ArrayLike<number> | undefined,
): Float64Array {
  const room = new Float64Array(model.nodes.length)
  const order = shownOrder(model, shown)
  for (let i = order.length - 1; i >= 0; i--) {
    const at = order[i]
    const kids = model.children[at].filter((child) => shown[child])
    const own = slotOf(radii, at) / SLOT
    room[at] = Math.max(
      own,
      kids.reduce((sum, child) => sum + room[child], 0),
    )
  }
  return room
}

/**
 * The mind-map layout: the root in the middle, each depth on a ring, each node's children in a
 * wedge as wide as the room they need (the number of leaves under them, more for a big node).
 * `radii` (world units) gives big nodes room; without it every node is taken as small. Pure and deterministic.
 */
export function radialLayout(
  model: MapModel,
  shown: readonly boolean[],
  radii?: ArrayLike<number>,
): Points {
  const n = model.nodes.length
  const x = new Float64Array(n).fill(NaN)
  const y = new Float64Array(n).fill(NaN)
  const leaves = roomOf(model, shown, radii)
  const perDepth = new Map<number, number>()
  const widest = new Map<number, number>()
  model.nodes.forEach((_, i) => {
    if (!shown[i]) return
    const depth = model.depth[i]
    perDepth.set(depth, (perDepth.get(depth) ?? 0) + 1)
    widest.set(depth, Math.max(widest.get(depth) ?? 0, radii ? radii[i] : 0))
  })
  let ring = RING
  for (const [depth, count] of perDepth)
    if (depth > 0) ring = Math.max(ring, (SLOT * count) / (TAU * depth))
  if (radii) {
    // two neighbouring rings never let their biggest nodes touch
    for (const [depth, r] of widest)
      ring = Math.max(ring, r + (widest.get(depth + 1) ?? 0) + EDGE_GAP)
    // a big node gets an arc at least as long as its slot
    const roots = model.nodes.flatMap((_, i) => (model.parent[i] === -1 && shown[i] ? [i] : []))
    const total = roots.reduce((sum, i) => sum + leaves[i], 0)
    model.nodes.forEach((_, i) => {
      const depth = model.depth[i]
      if (!shown[i] || depth === 0 || slotOf(radii, i) <= SLOT) return
      ring = Math.max(ring, (slotOf(radii, i) * total) / (TAU * depth * leaves[i]))
    })
  }
  const place = (at: number, from: number, to: number) => {
    const middle = (from + to) / 2
    const radius = model.depth[at] * ring
    x[at] = radius === 0 ? 0 : Math.cos(middle) * radius
    y[at] = radius === 0 ? 0 : Math.sin(middle) * radius
    const kids = model.children[at].filter((child) => shown[child])
    const total = kids.reduce((sum, child) => sum + leaves[child], 0)
    let angle = from
    for (const child of kids) {
      const span = ((to - from) * leaves[child]) / total
      place(child, angle, angle + span)
      angle += span
    }
  }
  model.nodes.forEach((_, i) => {
    if (model.parent[i] === -1 && shown[i]) place(i, 0, TAU)
  })
  return { x, y }
}
