import type { Focus } from './focus'

/** What a node outside a traced path keeps of its strength. */
export const FADED = 0.1

/** What a node outside a hover or selection focus keeps of its strength (the agreed spec). */
export const FOCUS_FADED = 0.14

/** The share of the way to its target each node moves every frame. */
export const DIM_EASE = 0.14

/** How much of its strength a faded node keeps, by what faded it. */
export const fadedLevel = (focus: Pick<Focus, 'traced'> | null) =>
  focus?.traced ? FADED : FOCUS_FADED

/**
 * How strong each node is drawn, its `dim`: 1 in focus or with no focus, else `fadedLevel`. Every frame it moves
 * 0.14 of the way to its target, so the map never snaps between a hover and the next. A node first seen takes its
 * target at once. With `ease` false (reduced motion) every change is immediate.
 */
export class Fade {
  private dims = new Map<string, number>()

  /** Moves every node one frame toward its target; true while something is still moving. */
  step(ids: Iterable<string>, focus: Focus | null, ease: boolean): boolean {
    const faded = fadedLevel(focus)
    const next = new Map<string, number>()
    let moving = false
    for (const id of ids) {
      const target = !focus || focus.nodes.has(id) ? 1 : faded
      const from = this.dims.get(id) ?? target
      let to = ease ? from + (target - from) * DIM_EASE : target
      if (Math.abs(target - to) < 0.005) to = target
      else moving = true
      next.set(id, to)
    }
    this.dims = next
    return moving
  }

  /** How strong a node is drawn now. */
  strength(id: string): number {
    return this.dims.get(id) ?? 1
  }
}
