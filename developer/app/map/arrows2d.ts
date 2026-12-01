import { linkArrow, linkColour, type LinkLookInput } from './linkLook'
import type { ViewLink, ViewNode } from './view'

type Drawn = ViewLink & { __controlPoints?: number[] | null }

/** Where along a line its arrowhead's middle sits, from the source (0) to the target (1). */
export const ARROW_AT = 0.6

/** The base of an arrowhead as a share of its length. */
const BASE_SHARE = 0.8

/** The point at `t` along a line (straight, or the graph library's quadratic curve) and its direction there. */
function along(a: ViewNode, b: ViewNode, cp: number[] | null | undefined, t: number) {
  const [ax, ay, bx, by] = [a.x ?? 0, a.y ?? 0, b.x ?? 0, b.y ?? 0]
  if (!cp || cp.length !== 2)
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, dx: bx - ax, dy: by - ay }
  const [cx, cy] = cp
  const u = 1 - t
  return {
    x: u * u * ax + 2 * u * t * cx + t * t * bx,
    y: u * u * ay + 2 * u * t * cy + t * t * by,
    dx: 2 * u * (cx - ax) + 2 * t * (bx - cx),
    dy: 2 * u * (cy - ay) + 2 * t * (by - cy),
  }
}

/**
 * Draws a line's arrowhead (`linkArrow`, its length in CSS pixels) as a filled triangle pointing toward the target,
 * sized on screen whatever the zoom and clearly wider than the line, in the line's colour. Nothing when the line
 * carries none now.
 */
export function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  link: Drawn,
  k: number,
  input: LinkLookInput,
) {
  const px = linkArrow(link, input)
  const a = link.source
  const b = link.target
  if (
    px <= 0 ||
    typeof a === 'string' ||
    typeof b === 'string' ||
    a.x === undefined ||
    b.x === undefined
  )
    return
  const at = along(a, b, link.__controlPoints, ARROW_AT)
  const d = Math.hypot(at.dx, at.dy) || 1
  const [ux, uy] = [at.dx / d, at.dy / d]
  const half = px / 2 / k
  const wing = (px * BASE_SHARE) / 2 / k
  const tip = { x: at.x + ux * half, y: at.y + uy * half }
  const back = { x: at.x - ux * half, y: at.y - uy * half }
  ctx.fillStyle = linkColour(link, input)
  ctx.beginPath()
  ctx.moveTo(tip.x, tip.y)
  ctx.lineTo(back.x - uy * wing, back.y + ux * wing)
  // a slight notch, so the head reads as an arrow rather than a blob
  ctx.lineTo(at.x - ux * half * 0.55, at.y - uy * half * 0.55)
  ctx.lineTo(back.x + uy * wing, back.y - ux * wing)
  ctx.closePath()
  ctx.fill()
}
