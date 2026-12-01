import { dashOffset, linkColour, linkWidth, type LinkLookInput } from './linkLook'
import { dashPattern } from './style'
import type { ViewLink, ViewNode } from './view'

type Drawn = ViewLink & { __controlPoints?: number[] | null }

/**
 * Draws one flowing line (`linkFlows`) in place of the graph library's: the same path, colour, width and stripe,
 * with its dashes offset by the time, so they move steadily toward the target.
 */
export function drawFlowingLink(
  ctx: CanvasRenderingContext2D,
  link: Drawn,
  k: number,
  input: LinkLookInput,
  now: number,
) {
  const a = link.source as ViewNode
  const b = link.target as ViewNode
  if (typeof a === 'string' || typeof b === 'string' || a.x === undefined || b.x === undefined)
    return
  ctx.beginPath()
  ctx.moveTo(a.x, a.y ?? 0)
  const cp = link.__controlPoints
  if (cp && cp.length === 2) ctx.quadraticCurveTo(cp[0], cp[1], b.x, b.y ?? 0)
  else ctx.lineTo(b.x, b.y ?? 0)
  ctx.strokeStyle = linkColour(link, input)
  ctx.lineWidth = linkWidth(link, input.focus) / k
  ctx.setLineDash(dashPattern(input.styles.layers[link.layer]?.dash ?? 'solid') ?? [])
  ctx.lineDashOffset = dashOffset(now, k)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineDashOffset = 0
}
