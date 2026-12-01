import type { Spot } from './labelPlan'
import { withAlpha, type Palette } from './palette'

/** A name drawn in a pill beside its node, or a group's quieter name; a far one has a leader line `from` its node. */
export type Pill = {
  text: string
  font: string
  size: number
  spot: Spot
  from?: { x: number; y: number; r: number }
  /** A group's name, quieter than a node's */
  quiet?: boolean
}

/** Light text on a soft shadow of the page's darkest colour: readable over lines and glow alike. */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  x: number,
  y: number,
  colour: string,
  palette: Palette,
  align: CanvasTextAlign = 'center',
) {
  ctx.font = font
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.shadowColor = palette.background
  ctx.shadowBlur = 6
  ctx.fillStyle = colour
  ctx.fillText(text, x, y)
  ctx.fillText(text, x, y)
  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'
}

export function drawPill(ctx: CanvasRenderingContext2D, pill: Pill, k: number, palette: Palette) {
  const { spot, from } = pill
  const cx = spot.x + spot.w / 2
  const cy = spot.y + spot.h / 2
  if (spot.leader && from) {
    const angle = Math.atan2(cy - from.y, cx - from.x)
    ctx.strokeStyle = withAlpha(palette.muted, 0.7)
    ctx.lineWidth = 1 / k
    ctx.beginPath()
    ctx.moveTo(from.x + Math.cos(angle) * from.r, from.y + Math.sin(angle) * from.r)
    ctx.lineTo(cx, cy)
    ctx.stroke()
  }
  drawText(
    ctx,
    pill.text,
    pill.font,
    cx,
    cy,
    pill.quiet ? palette.muted : palette.foreground,
    palette,
  )
}
