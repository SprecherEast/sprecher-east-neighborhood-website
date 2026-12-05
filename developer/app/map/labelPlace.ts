/** A box in the plane with its centre, size and turn (radians), for a name that may be tilted. */
export type Oriented = { cx: number; cy: number; w: number; h: number; angle: number }

/** The most a name is ever tilted from flat, either way: 45 degrees. */
export const MAX_TILT = Math.PI / 4

/**
 * The tilt a name takes when set along a line running at `angle`: turned to the side that reads upright (never
 * upside down) and held within `MAX_TILT` of flat, so a steep line gives a name 45 degrees at most.
 */
export function uprightTilt(angle: number): number {
  let a = Math.atan2(Math.sin(angle), Math.cos(angle))
  if (a > Math.PI / 2) a -= Math.PI
  else if (a < -Math.PI / 2) a += Math.PI
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, a)) || 0
}

const corners = ({ cx, cy, w, h, angle }: Oriented) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const [hw, hh] = [w / 2, h / 2]
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }))
}

const project = (points: { x: number; y: number }[], axis: { x: number; y: number }) => {
  const values = points.map((p) => p.x * axis.x + p.y * axis.y)
  return [Math.min(...values), Math.max(...values)] as const
}

const axesOf = ({ angle }: Oriented) => [
  { x: Math.cos(angle), y: Math.sin(angle) },
  { x: -Math.sin(angle), y: Math.cos(angle) },
]

/** Whether two boxes overlap, turned or not (the separating axis test). Boxes that only touch do not overlap. */
export function obbOverlaps(a: Oriented, b: Oriented): boolean {
  const [pa, pb] = [corners(a), corners(b)]
  for (const axis of [...axesOf(a), ...axesOf(b)]) {
    const [a0, a1] = project(pa, axis)
    const [b0, b1] = project(pb, axis)
    if (a1 <= b0 || b1 <= a0) return false
  }
  return true
}

/** A rectangle of the plane by its edges, in world units: the part of the drawing names must stay inside. */
export type Bounds = { x0: number; y0: number; x1: number; y1: number }

/** Whether every corner of a box, turned or not, lies inside `room`. */
export function insideRoom(box: Oriented, room: Bounds): boolean {
  return corners(box).every(
    (p) => p.x >= room.x0 && p.x <= room.x1 && p.y >= room.y0 && p.y <= room.y1,
  )
}

/** How far a point is from a box, turned or not: 0 inside it. */
export function distanceToBox(box: Oriented, x: number, y: number): number {
  const [c, s] = [Math.cos(-box.angle), Math.sin(-box.angle)]
  const [dx, dy] = [x - box.cx, y - box.cy]
  // the point in the box's own frame, then the nearest point of the box to it
  const [lx, ly] = [dx * c - dy * s, dx * s + dy * c]
  const nearX = Math.max(-box.w / 2, Math.min(box.w / 2, lx))
  const nearY = Math.max(-box.h / 2, Math.min(box.h / 2, ly))
  return Math.hypot(lx - nearX, ly - nearY)
}

/** Whether a disc (a count badge) touches a box, turned or not. */
export function badgeHits(box: Oriented, disc: { x: number; y: number; r: number }): boolean {
  return distanceToBox(box, disc.x, disc.y) < disc.r
}

type Spot = { x?: number; y?: number; radius: number }

/** The tilts tried, in turn, before a name is given up: gentle first, 45 degrees last. */
const TILTS = [15, 30, 45].flatMap((d) => [(d * Math.PI) / 180, (-d * Math.PI) / 180])

/**
 * Where a name may go, best first: flat under its node (the default); set along the line from its parent, held
 * within 45 degrees of flat; tilted under the node; then flat and tilted above it and beside it, to the right and the
 * left; last, as many places further out along that line as `further` asks. `w` and `h` are the name's box in
 * world units and `k` the zoom.
 */
export function placements(
  node: Spot,
  { w, h, k }: { w: number; h: number; k: number },
  parent?: { x?: number; y?: number },
  /** How many places further out along the line from the parent are tried last, each a name's height on */
  further = 0,
): Oriented[] {
  const [x, y] = [node.x ?? 0, node.y ?? 0]
  const gap = 5 / k
  const lift = (a: number) => (w / 2) * Math.abs(Math.sin(a))
  const below = (angle: number): Oriented => ({
    cx: x,
    cy: y + node.radius + gap + h / 2 + lift(angle),
    w,
    h,
    angle,
  })
  const above = (angle: number): Oriented => ({
    cx: x,
    cy: y - node.radius - gap - h / 2 - lift(angle),
    w,
    h,
    angle,
  })
  const reach = (a: number) => (w / 2) * Math.abs(Math.cos(a)) + (h / 2) * Math.abs(Math.sin(a))
  const beside = (side: 1 | -1, angle: number): Oriented => ({
    cx: x + side * (node.radius + gap + reach(angle)),
    cy: y,
    w,
    h,
    angle,
  })
  const out: Oriented[] = [below(0)]
  const along: Oriented[] = []
  if (parent?.x !== undefined && parent.y !== undefined) {
    const [dx, dy] = [x - parent.x, y - parent.y]
    const length = Math.hypot(dx, dy)
    if (length > 0) {
      const angle = uprightTilt(Math.atan2(dy, dx))
      for (let step = 0; step <= further; step++) {
        const away = node.radius + gap + reach(angle) + step * h
        along.push({ cx: x + (dx / length) * away, cy: y + (dy / length) * away, w, h, angle })
      }
    }
  }
  out.push(...along.slice(0, 1))
  out.push(...TILTS.map(below), above(0), ...TILTS.map(above))
  out.push(beside(1, 0), beside(-1, 0), ...TILTS.flatMap((a) => [beside(1, a), beside(-1, a)]))
  return [...out, ...along.slice(1)]
}
