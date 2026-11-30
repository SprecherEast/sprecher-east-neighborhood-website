import { worldToScreen, type Camera } from './camera'
import type { MapModel } from './model'
import type { Points } from './arrange'

/**
 * The node under a screen point, or -1. `radiusOf` is a node's radius on the screen, and `slop` (pixels) widens every node so a small one is easy to
 * tap; the nearest centre wins when several overlap.
 */
export function nodeAtPoint(
  model: MapModel,
  shown: readonly boolean[],
  points: Points,
  cam: Camera,
  radiusOf: (node: number) => number,
  sx: number,
  sy: number,
  slop = 4,
): number {
  let best = -1
  let bestDistance = Infinity
  for (let i = 0; i < model.nodes.length; i++) {
    if (!shown[i]) continue
    const at = worldToScreen(cam, points.x[i], points.y[i])
    const d = Math.hypot(at.x - sx, at.y - sy)
    if (d <= radiusOf(i) + slop && d < bestDistance) {
      best = i
      bestDistance = d
    }
  }
  return best
}

/**
 * Of the connected nodes, the one lying most nearly in the direction (`dx`, `dy`) from `from`, or -1 when
 * none is within a quarter turn of it: what an arrow key does on the map.
 */
export function neighbourInDirection(
  points: Points,
  from: number,
  connected: readonly number[],
  dx: number,
  dy: number,
): number {
  let best = -1
  let bestScore = Math.cos(Math.PI / 4)
  for (const other of connected) {
    const ex = points.x[other] - points.x[from]
    const ey = points.y[other] - points.y[from]
    const length = Math.hypot(ex, ey)
    if (length === 0) continue
    const score = (ex * dx + ey * dy) / (length * Math.hypot(dx, dy))
    if (score > bestScore) {
      best = other
      bestScore = score
    }
  }
  return best
}
