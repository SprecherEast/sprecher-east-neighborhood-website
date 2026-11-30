type Point = { x: number; y: number; z: number }

/** The least the 3D camera shows across, in graph units: about what the flat view shows at its closest framing. */
export const MIN_SPAN_3D = 360

const add = (a: Point, b: Point, s = 1) => ({
  x: a.x + b.x * s,
  y: a.y + b.y * s,
  z: a.z + b.z * s,
})
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a: Point, b: Point) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})
const unit = (a: Point) => {
  const l = Math.hypot(a.x, a.y, a.z) || 1
  return { x: a.x / l, y: a.y / l, z: a.z / l }
}

/**
 * Where the camera goes to show every node of `nodes` (with its size) in 3D, from the direction it already looks
 * (`direction`, from what it looks at toward the camera): the nodes are measured across, up and in depth as the
 * camera sees them, it looks at their middle, and it stands just far enough that they fill at most `share` of the
 * view across and up (less than 1 keeps room for names and covered edges), for a vertical field of view `fovDeg`
 * and `aspect` (width over height). `shift` moves them off the middle of the view, up or down, to the middle of the
 * room no sheet or bar covers: a share of half the view's height, positive downward. Null with nothing to show.
 */
export function cameraFor(
  nodes: readonly { x?: number; y?: number; z?: number; radius: number }[],
  direction: Point,
  fovDeg: number,
  aspect: number,
  share: { across: number; up: number },
  shift = 0,
): { position: Point; lookAt: Point } | null {
  const placed = nodes.filter((n) => n.x !== undefined && n.y !== undefined)
  if (placed.length === 0) return null
  const back = unit(direction)
  const across = unit(cross({ x: 0, y: 1, z: 0 }, back))
  const up = cross(back, across)
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const n of placed) {
    const p = { x: n.x ?? 0, y: n.y ?? 0, z: n.z ?? 0 }
    ;[across, up, back].forEach((axis, i) => {
      const v = dot(p, axis)
      lo[i] = Math.min(lo[i], v - n.radius)
      hi[i] = Math.max(hi[i], v + n.radius)
    })
  }
  const mid = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2)
  const middle = add(add(add({ x: 0, y: 0, z: 0 }, across, mid[0]), up, mid[1]), back, mid[2])
  const tanUp = Math.tan((fovDeg * Math.PI) / 360)
  // never closer than a set span across, so a node alone is not drawn huge
  const halfAcross = Math.max((hi[0] - lo[0]) / 2, MIN_SPAN_3D / 2)
  const halfUp = (hi[1] - lo[1]) / 2
  const halfDepth = (hi[2] - lo[2]) / 2
  // a little nearer than the front of the nodes: perspective makes the far ones smaller, so they still fit
  const distance =
    Math.max(halfAcross / (tanUp * aspect * share.across), halfUp / (tanUp * share.up)) +
    halfDepth * 0.35
  // raising the camera and what it looks at together shows the nodes lower on screen, and the reverse
  const lookAt = add(middle, up, shift * distance * tanUp)
  return { position: add(lookAt, back, distance), lookAt }
}
