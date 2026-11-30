import type { Points } from './arrange'
import type { MapModel } from './model'

const CLOSE = 0.05

/** Moves every shown node part of the way (`ease`, 0 to 1) to its place. True while any is still on its way. */
export function easeToward(
  display: Points,
  target: Points,
  shown: readonly boolean[],
  ease: number,
): boolean {
  let moving = false
  for (let i = 0; i < display.x.length; i++) {
    if (!shown[i]) continue
    const ex = target.x[i] - display.x[i]
    const ey = target.y[i] - display.y[i]
    if (Math.abs(ex) > CLOSE || Math.abs(ey) > CLOSE) {
      display.x[i] += ex * ease
      display.y[i] += ey * ease
      moving = true
    } else {
      display.x[i] = target.x[i]
      display.y[i] = target.y[i]
    }
  }
  return moving
}

/** Puts every shown node in its place at once (for a reader who asked for less motion). */
export function snapToTarget(display: Points, target: Points, shown: readonly boolean[]) {
  for (let i = 0; i < display.x.length; i++) {
    if (!shown[i]) continue
    display.x[i] = target.x[i]
    display.y[i] = target.y[i]
  }
}

/**
 * Makes the shown nodes drawable: a node newly shown starts on its parent (so it grows out of the part that holds it)
 * and is noted in `born`; a node no longer shown is cleared.
 */
export function placeNewcomers(
  model: MapModel,
  shown: readonly boolean[],
  display: Points,
  target: Points,
  born: Map<number, number>,
  now: number,
) {
  for (let i = 0; i < model.nodes.length; i++) {
    if (!shown[i]) {
      display.x[i] = NaN
      display.y[i] = NaN
    } else if (Number.isNaN(display.x[i])) {
      const parent = model.parent[i]
      const onParent = parent >= 0 && !Number.isNaN(display.x[parent])
      display.x[i] = onParent ? display.x[parent] : target.x[i]
      display.y[i] = onParent ? display.y[parent] : target.y[i]
      born.set(i, now)
    }
  }
}

/** Moves a node by (`dx`, `dy`) in each set of points, and the shown parts inside it along with it. */
export function moveWithParts(
  model: MapModel,
  shown: readonly boolean[],
  sets: Points[],
  node: number,
  dx: number,
  dy: number,
) {
  const stack = [node]
  while (stack.length > 0) {
    const at = stack.pop() as number
    for (const points of sets) {
      points.x[at] += dx
      points.y[at] += dy
    }
    for (const child of model.children[at]) if (shown[child]) stack.push(child)
  }
}
