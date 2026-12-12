import type { Level } from './view'

/** How long one part takes to grow from nothing to full size, in ms. */
export const GROW_MS = 520
/** How long the camera takes to fly in from far out to the fitted view, in ms. */
export const FLY_MS = 1600
/** The first drawing's parts begin this long after it starts, plus `STAGGER_MS` a ring deeper. */
export const OPENING_DELAY_MS = 150
/** The delay between one ring of the first drawing and the next, in ms: the centre, the domains, the areas. */
export const STAGGER_MS = 220
/** The most a part's own start is put off by chance in the first drawing, and when it opens later, in ms. */
export const JITTER_MS = 160
export const LATER_JITTER_MS = 90

/** Slow at both ends, fast in the middle: every camera move eases like this. */
export const easeInOutCubic = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2
}

const BACK = 1.5
/** Rises past 1 a little and settles back to it (ease-out-back). */
export function easeOutBack(t: number): number {
  const x = Math.min(1, Math.max(0, t)) - 1
  return 1 + (BACK + 1) * x ** 3 + BACK * x ** 2
}

/** Where the camera is: a zoom, and the graph point at the middle of the drawing. */
export type Eye = { k: number; x: number; y: number }

/** The camera `t` ms into the fly-in from `from` to `to`: the zoom moves in a straight line, easing in and out, like every other flight. */
export function flyAt(from: Eye, to: Eye, t: number): Eye {
  const e = easeInOutCubic(t / FLY_MS)
  return {
    k: from.k + (to.k - from.k) * e,
    x: from.x + (to.x - from.x) * e,
    y: from.y + (to.y - from.y) * e,
  }
}

const RING: Record<Level, number> = { root: 0, module: 1, cluster: 2, part: 3 }

/**
 * When each part of the map grows in. The first drawing grows ring by ring, the centre first, each part from
 * nothing to full size with a slight overshoot, a little off the ring's own beat by chance; a part that appears later
 * (an area opened) grows at once from where it starts, beside its parent. With reduced motion (`motion` false) every
 * part is full size from the start.
 */
export class Entrance {
  private born = new Map<string, number>()
  private last = 0
  /** The list last looked at: the same list again has nothing new in it, so it is not walked every frame. */
  private seen: readonly unknown[] | null = null

  constructor(
    private readonly motion: boolean,
    private readonly random: () => number = Math.random,
  ) {}

  /**
   * Notes the parts drawn now; those not seen before are given their start, and one that went away and comes back
   * (an area closed, then opened) is new again.
   */
  observe(nodes: readonly { id: string; level: Level }[], now: number) {
    if (!this.motion || nodes === this.seen) return
    this.seen = nodes
    if (this.born.size > 0) {
      const present = new Set(nodes.map((n) => n.id))
      for (const id of this.born.keys()) if (!present.has(id)) this.born.delete(id)
    }
    const first = this.born.size === 0
    for (const node of nodes) {
      if (this.born.has(node.id)) continue
      const start = first
        ? now + OPENING_DELAY_MS + RING[node.level] * STAGGER_MS + this.random() * JITTER_MS
        : now + this.random() * LATER_JITTER_MS
      this.born.set(node.id, start)
      this.last = Math.max(this.last, start + GROW_MS)
    }
  }

  /** Begins the first drawing's growth again from `now` (the camera starts its fly-in then). */
  restart(nodes: readonly { id: string; level: Level }[], now: number) {
    this.born.clear()
    this.last = 0
    this.seen = null
    this.observe(nodes, now)
  }

  /** How far a part has appeared, from 0 to 1, in a straight line over `GROW_MS`: its opacity and its lines follow it. */
  appearance(id: string, now: number): number {
    if (!this.motion) return 1
    const start = this.born.get(id)
    if (start === undefined) return 1
    return Math.min(1, Math.max(0, (now - start) / GROW_MS))
  }

  /** How big a part is drawn, 0 before it starts, a little over 1 at its peak, 1 once grown. */
  scale(id: string, now: number): number {
    const ap = this.appearance(id, now)
    return ap <= 0 ? 0 : easeOutBack(ap)
  }

  /** Whether any part is yet to finish growing. */
  growing(now: number): boolean {
    return this.motion && now < this.last
  }
}
