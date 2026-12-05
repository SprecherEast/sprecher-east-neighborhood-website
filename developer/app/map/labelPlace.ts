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

/** A line drawn from a node's edge to its name, where the name stands away from its node (`leaderPlacements`). */
export type Leader = { x0: number; y0: number; x1: number; y1: number }

/** The directions a name set away from its node is tried in, below first, then round both ways to above. */
const LEADER_TURNS = [90, 60, 120, 30, 150, 0, 180, 330, 210, 300, 240, 270].map(
  (d) => (d * Math.PI) / 180,
)

/** The most steps the grid of places away from a node takes across the free room, each way. */
export const LEADER_GRID = 40

/**
 * The last places a name that must show may go, level, with a leader line from its node: with a `room`, every
 * place inside it on a grid a quarter of the name's width across and half its height down (at most `LEADER_GRID`
 * steps each way), so any free spot is found; with none, a ring further out each time (a name's height apart, `rings` of them) in each of
 * `LEADER_TURNS`. The caller orders them by how near they are. `w` and `h` are the name's box in world units and
 * `k` the zoom.
 */
export function leaderPlacements(
  node: Spot,
  { w, h, k }: { w: number; h: number; k: number },
  { room, rings }: { room?: Bounds; rings: number },
): Oriented[] {
  const [x, y] = [node.x ?? 0, node.y ?? 0]
  const out: Oriented[] = []
  if (room) {
    // a quarter of a name across and half one down, but no finer than `LEADER_GRID` steps over the room each way,
    // so a wide screen does not try thousands of places on every frame
    const across = Math.max(w / 4, (room.x1 - room.x0) / LEADER_GRID)
    const down = Math.max(h / 2, (room.y1 - room.y0) / LEADER_GRID)
    for (let cy = room.y0 + h / 2; cy <= room.y1 - h / 2; cy += down)
      for (let cx = room.x0 + w / 2; cx <= room.x1 - w / 2; cx += across)
        out.push({ cx, cy, w, h, angle: 0 })
    return out
  }
  for (let ring = 1; ring <= rings; ring++) {
    const away = node.radius + 5 / k + ring * h
    for (const turn of LEADER_TURNS) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)]
      out.push({ cx: x + c * (away + w / 2), cy: y + s * (away + h / 2), w, h, angle: 0 })
    }
  }
  return out
}

/** The leader line from a node's edge to the nearest point of its name's box (level, as `leaderPlacements` sets it). */
export function leaderTo(node: Spot, box: Oriented): Leader {
  const [x, y] = [node.x ?? 0, node.y ?? 0]
  const x1 = Math.max(box.cx - box.w / 2, Math.min(box.cx + box.w / 2, x))
  const y1 = Math.max(box.cy - box.h / 2, Math.min(box.cy + box.h / 2, y))
  const length = Math.hypot(x1 - x, y1 - y) || 1
  return {
    x0: x + ((x1 - x) / length) * node.radius,
    y0: y + ((y1 - y) / length) * node.radius,
    x1,
    y1,
  }
}

/** Whether a leader line passes through a box, turned or not (checked at points a little apart along it). */
export function leaderCrosses(line: Leader, box: Oriented): boolean {
  const steps = 16
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (
      distanceToBox(box, line.x0 + (line.x1 - line.x0) * t, line.y0 + (line.y1 - line.y0) * t) === 0
    )
      return true
  }
  return false
}

/** How near a leader line comes to a point. */
export function leaderDistance(line: Leader, x: number, y: number): number {
  const [dx, dy] = [line.x1 - line.x0, line.y1 - line.y0]
  const t = Math.max(
    0,
    Math.min(1, ((x - line.x0) * dx + (y - line.y0) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(x - (line.x0 + t * dx), y - (line.y0 + t * dy))
}

/** Whether two leader lines cross (or touch) each other. */
export function leadersCross(a: Leader, b: Leader): boolean {
  const side = (p: Leader, x: number, y: number) =>
    Math.sign((p.x1 - p.x0) * (y - p.y0) - (p.y1 - p.y0) * (x - p.x0))
  return side(a, b.x0, b.y0) !== side(a, b.x1, b.y1) && side(b, a.x0, a.y0) !== side(b, a.x1, a.y1)
}

/** A leader line's length. */
export const leaderLength = (line: Leader) => Math.hypot(line.x1 - line.x0, line.y1 - line.y0)
