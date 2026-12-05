import { radialTargets } from './radial'
import {
  ALPHA_MIN,
  anchorOf,
  roomFor,
  ANCHOR_PULL,
  CENTRE_PULL,
  childShare,
  chargeOf,
  COLLIDE_AIR,
  COLLIDE_AIR_GROUP,
  COLLIDE_PUSH,
  DRAG_ALPHA,
  GRAVITY,
  hasChildren,
  linkStrength,
  OPEN_ALPHA,
  OPENING_ALPHA,
  OPENING_TICKS,
  RADIAL_PULL,
  RADIAL_REPULSION,
  REACH,
  restingLength,
  SPEED_CAP,
  VELOCITY_KEEP,
  type Layout,
} from './spec'
import type { ViewLink, ViewNode } from './view'

type Moving = ViewNode & { vx?: number; vy?: number; vz?: number }

/**
 * The clock of the layout's alpha. The graph library's own alpha runs from 1 and decays by the same factor, so
 * the spec's alpha is it times `scale`: 1 for the opening's first ticks, then set to `OPENING_ALPHA` after
 * `OPENING_TICKS`; a group opened raises it to at least `OPEN_ALPHA`, Expand all to 1, a drag or a drop to theirs.
 */
export class AlphaClock {
  scale = 1
  /** The spec's alpha at the last tick. */
  last = 1
  /** Ticks run since the opening began. */
  ticks = 0
  private begun = false

  private floor: number = OPEN_ALPHA
  private held = false

  /** While a part is dragged the spec's alpha is held at `DRAG_ALPHA` or more. */
  hold(on: boolean) {
    this.held = on
  }

  /** Raises the spec's alpha to at least `floor` now; the caller restarts the library's alpha at 1. */
  reheat(floor: number) {
    this.scale = Math.max(this.last, floor)
  }

  /** The next change of nodes raises the spec's alpha to at least `floor` (Expand all asks for 1). */
  raise(floor: number) {
    this.floor = Math.max(this.floor, floor)
  }

  /** Called when the nodes change (the graph library restarts its alpha at 1): a floor for the spec's alpha. */
  restart() {
    if (!this.begun) {
      this.begun = true
      this.scale = 1
    } else this.scale = Math.max(this.last, this.floor)
    this.floor = OPEN_ALPHA
  }

  /** The spec's alpha for the library's `alpha` on this tick, and the tick counted. */
  read(alpha: number): number {
    this.ticks += 1
    if (this.begun && this.ticks === OPENING_TICKS + 1)
      this.scale = OPENING_ALPHA / Math.max(1e-9, alpha)
    this.last = Math.max(alpha * this.scale, this.held ? DRAG_ALPHA : 0)
    return this.last
  }
}

/**
 * The layout's one force: every pair of parts pushes apart and keeps off each other, the lines pull, and the
 * centre, the domains' anchors (organic) or every part's ring place (mind map) pull; then each part keeps
 * `VELOCITY_KEEP` of its speed, capped (the graph library applies the move). Written out as one tick of the agreed
 * spec; `links` gives the lines the graph library holds. `random` gives the nudge for two parts on one spot
 * (`repel`): the page's own dice by default, a seeded one for a layout that must settle the same every time.
 */
export function specForce(
  layout: Layout,
  links: () => readonly ViewLink[],
  clock = new AlphaClock(),
  random: () => number = Math.random,
) {
  let nodes: Moving[] = []
  let targets = new Map<string, { x: number; y: number }>()
  let anchors = new Map<string, { x: number; y: number }>()
  let anchorPull = ANCHOR_PULL
  const force = (alpha: number) => {
    if (nodes.length === 0) return
    const a = clock.read(alpha)
    if (a < ALPHA_MIN) return
    repel(nodes, a * (layout === 'mind' ? RADIAL_REPULSION : 1), random)
    for (const l of links()) pull(l, layout, a)
    for (const n of nodes) {
      const [x, y] = [n.x ?? 0, n.y ?? 0]
      const t = targets.get(n.id)
      const home = anchors.get(n.id)
      if (layout === 'mind' && t) {
        const k = RADIAL_PULL.base + RADIAL_PULL.alpha * a
        n.vx = (n.vx ?? 0) + (t.x - x) * k
        n.vy = (n.vy ?? 0) + (t.y - y) * k
      } else if (n.level === 'root') {
        n.vx = (n.vx ?? 0) - x * CENTRE_PULL * a
        n.vy = (n.vy ?? 0) - y * CENTRE_PULL * a
      } else if (home) {
        n.vx = (n.vx ?? 0) + (home.x - x) * anchorPull * a
        n.vy = (n.vy ?? 0) + (home.y - y) * anchorPull * a
      } else {
        n.vx = (n.vx ?? 0) - x * GRAVITY * a
        n.vy = (n.vy ?? 0) - y * GRAVITY * a
      }
      n.vz = (n.vz ?? 0) - (n.z ?? 0) * 0.1 * a
      // the library keeps VELOCITY_KEEP of the speed after this, so the cap here is the capped speed before it
      const v = Math.hypot(n.vx ?? 0, n.vy ?? 0)
      const cap = SPEED_CAP / VELOCITY_KEEP
      if (v > cap) {
        n.vx = ((n.vx ?? 0) * cap) / v
        n.vy = ((n.vy ?? 0) * cap) / v
      }
    }
  }
  force.initialize = (all: Moving[]) => {
    nodes = all
    if (all.length > 0) clock.restart()
    targets = layout === 'mind' ? radialTargets(all) : new Map()
    const domains = all.filter((n) => n.level === 'module')
    anchors = new Map(domains.map((d, i) => [d.id, anchorOf(i, domains.length)]))
    anchorPull = ANCHOR_PULL * roomFor(domains.length) ** 2
  }
  return force
}

/**
 * Every pair closer than `REACH` pushes apart (charge over distance squared) and keeps off the other's size; two on
 * one spot are nudged apart by `random`.
 */
function repel(nodes: Moving[], alpha: number, random: () => number) {
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i]
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j]
      let dx = (b.x ?? 0) - (a.x ?? 0)
      let dy = (b.y ?? 0) - (a.y ?? 0)
      let d2 = dx * dx + dy * dy
      if (d2 > REACH * REACH) continue
      if (d2 < 1) {
        dx = random() - 0.5
        dy = random() - 0.5
        d2 = 1
      }
      const k = (((chargeOf(a) + chargeOf(b)) / 2) * alpha) / d2
      push(a, b, dx * k, dy * k)
      const d = Math.sqrt(d2)
      const rr =
        a.radius + b.radius + (hasChildren(a) && hasChildren(b) ? COLLIDE_AIR_GROUP : COLLIDE_AIR)
      if (d < rr) {
        const f = ((rr - d) / d) * COLLIDE_PUSH
        push(a, b, dx * f, dy * f)
      }
    }
  }
}

/** Moves `a` by -(x, y) and `b` by +(x, y) in speed, apart. */
function push(a: Moving, b: Moving, x: number, y: number) {
  a.vx = (a.vx ?? 0) - x
  a.vy = (a.vy ?? 0) - y
  b.vx = (b.vx ?? 0) + x
  b.vy = (b.vy ?? 0) + y
}

/** A line pulls its ends toward its resting length; its child end takes `childShare` of the move. */
function pull(l: ViewLink, layout: Layout, alpha: number) {
  const [a, b] = [l.source, l.target]
  if (typeof a === 'string' || typeof b === 'string') return
  const strength = linkStrength(l, layout)
  if (strength === 0) return
  const dx = (b.x ?? 0) - (a.x ?? 0)
  const dy = (b.y ?? 0) - (a.y ?? 0)
  const d = Math.max(1e-6, Math.hypot(dx, dy))
  const f = ((d - restingLength(l)) / d) * alpha * strength
  const child = childShare(l)
  const [m, o] = [a as Moving, b as Moving]
  o.vx = (o.vx ?? 0) - dx * f * child
  o.vy = (o.vy ?? 0) - dy * f * child
  m.vx = (m.vx ?? 0) + dx * f * (1 - child)
  m.vy = (m.vy ?? 0) + dy * f * (1 - child)
}
