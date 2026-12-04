import { DOT_RADIUS_PX, dotsAt } from './focusMotion'
import { particleColour, type LinkLookInput } from './linkLook'
import { withAlpha } from './palette'
import type { ViewLink, ViewNode } from './view'

type Drawn = ViewLink & { __controlPoints?: number[] | null }

/** A point `t` (0 to 1) along a line from `a` to `b`, straight or bent through the graph library's control point. */
export function pointOnLink(
  a: { x: number; y: number },
  b: { x: number; y: number },
  control: number[] | null | undefined,
  t: number,
): { x: number; y: number } {
  if (!control || control.length !== 2)
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
  const u = 1 - t
  return {
    x: u * u * a.x + 2 * u * t * control[0] + t * t * b.x,
    y: u * u * a.y + 2 * u * t * control[1] + t * t * b.y,
  }
}

/**
 * Draws the small dots that run along the relationship lines touching the focus, from each line's source to its
 * target (a two-way relationship is two lines, so dots run both ways). Drawn on top of the nodes, after the lines'
 * own flowing dashes, which they leave as they are. The drill-down's own lines carry none.
 */
export function drawFocusDots(
  ctx: CanvasRenderingContext2D,
  links: readonly ViewLink[],
  k: number,
  input: LinkLookInput,
  now: number,
) {
  const { focus } = input
  if (!focus || !input.particles) return
  const dots = dotsAt(now, true)
  for (const link of links as readonly Drawn[]) {
    if (link.tree || !focus.links.has(link.key)) continue
    const a = link.source as ViewNode
    const b = link.target as ViewNode
    if (typeof a === 'string' || typeof b === 'string') continue
    if (a.x === undefined || a.y === undefined || b.x === undefined || b.y === undefined) continue
    const colour = particleColour(link, input)
    for (const dot of dots) {
      const at = pointOnLink({ x: a.x, y: a.y }, { x: b.x, y: b.y }, link.__controlPoints, dot.t)
      ctx.fillStyle = withAlpha(colour, dot.alpha)
      ctx.beginPath()
      ctx.arc(at.x, at.y, DOT_RADIUS_PX / k, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
