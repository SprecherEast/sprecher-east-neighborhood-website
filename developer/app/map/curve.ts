/** Control point of the gentle curve between two ends: sideways of the middle, always on the same side. */
export function curveControl(ax: number, ay: number, bx: number, by: number, side: number) {
  const mx = (ax + bx) / 2
  const my = (ay + by) / 2
  return { x: mx + (by - ay) * 0.12 * side, y: my - (bx - ax) * 0.12 * side }
}

/** A point `t` along the quadratic curve. */
export function pointOnCurve(
  a: { x: number; y: number },
  c: { x: number; y: number },
  b: { x: number; y: number },
  t: number,
) {
  const u = 1 - t
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  }
}

/** Which side of the straight line a curve bows to: a pair always bows the same way, whichever end is drawn first. */
export const curveSide = (from: number, to: number) => (from < to ? 1 : -1)
