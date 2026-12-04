import type { Focus } from './focus'

/** How long a node takes to cover most of the way between lit and faded, in milliseconds: a few frames, never a snap. */
export const FADE_MS = 130

/** A frame longer than this counts as this long, so a pause (a hidden tab) does not make the next change jump. */
const MAX_STEP_MS = 100

/**
 * How lit each node is, from 0 (faded) to 1 (lit), easing toward what the focus says so the map never snaps
 * between a hover and the next. A node first seen takes its target at once. With `ease` false (reduced motion) every
 * change is immediate.
 */
export class Fade {
  private strengths = new Map<string, number>()
  private last: number | null = null

  /** Moves every node one frame's worth toward its target; true while something is still moving. */
  step(now: number, ids: Iterable<string>, focus: Focus | null, ease: boolean): boolean {
    const dt = this.last === null ? 0 : Math.min(MAX_STEP_MS, Math.max(0, now - this.last))
    this.last = now
    const share = ease ? 1 - Math.exp(-dt / FADE_MS) : 1
    const next = new Map<string, number>()
    let moving = false
    for (const id of ids) {
      const target = !focus || focus.nodes.has(id) ? 1 : 0
      const from = this.strengths.get(id) ?? target
      let to = from + (target - from) * share
      if (Math.abs(target - to) < 0.01) to = target
      else moving = true
      next.set(id, to)
    }
    this.strengths = next
    return moving
  }

  /** How lit a node is now. */
  strength(id: string): number {
    return this.strengths.get(id) ?? 1
  }
}
