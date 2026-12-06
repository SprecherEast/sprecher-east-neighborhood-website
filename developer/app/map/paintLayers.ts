import { BADGE, LAYER_BADGE, layerBadges } from './nodeSpec'
import type { Palette } from './palette'
import { bendOf, controlPoint, pointAt } from './lineSpec'
import type { ViewLink, ViewNode } from './view'

/**
 * MOCKUP (#1708): a port, an open circle (UML's ball of a provided interface), its rim dashed and a plus inside
 * while it is still to build.
 */
export function drawPort(
  ctx: CanvasRenderingContext2D,
  node: ViewNode,
  x: number,
  y: number,
  r: number,
  palette: Palette,
) {
  const circle = () => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
  }
  const tone = palette.tokens['muted-foreground']
  ctx.fillStyle = palette.card
  circle()
  ctx.fill()
  ctx.strokeStyle = tone
  ctx.lineWidth = 2
  ctx.setLineDash(node.planned ? [3, 2.5] : [])
  circle()
  ctx.stroke()
  ctx.setLineDash([])
  // the plus of a port to build, the same mark as its badge
  if (node.planned) {
    ctx.lineWidth = Math.max(1.4, r * 0.22)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x - r * 0.45, y)
    ctx.lineTo(x + r * 0.45, y)
    ctx.moveTo(x, y - r * 0.45)
    ctx.lineTo(x, y + r * 0.45)
    ctx.stroke()
    ctx.lineCap = 'butt'
  }
}

/** MOCKUP (#1708): the breaks to remove (a cross, a solid rim) and the ports to build (a plus, a dashed rim). */
export function drawLayerBadges(
  ctx: CanvasRenderingContext2D,
  node: ViewNode,
  k: number,
  palette: Palette,
) {
  for (const b of layerBadges(node, k)) {
    const tone = palette.tokens[b.kind === 'removes' ? 'destructive' : 'muted-foreground']
    const br = b.h / 2
    ctx.fillStyle = palette.card
    ctx.strokeStyle = tone
    ctx.lineWidth = 1.6 / k
    ctx.setLineDash(b.kind === 'builds' ? [3 / k, 2.2 / k] : [])
    ctx.beginPath()
    ctx.roundRect(b.x, b.y, b.w, b.h, br)
    ctx.fill()
    ctx.stroke()
    ctx.setLineDash([])
    // the glyph: a cross or a plus, in the layer's colour
    const gx = b.x + br * 0.95
    const gy = b.y + br
    const arm = br * 0.42
    ctx.lineWidth = br * 0.26
    ctx.lineCap = 'round'
    ctx.beginPath()
    if (b.kind === 'removes') {
      ctx.moveTo(gx - arm, gy - arm)
      ctx.lineTo(gx + arm, gy + arm)
      ctx.moveTo(gx + arm, gy - arm)
      ctx.lineTo(gx - arm, gy + arm)
    } else {
      ctx.moveTo(gx - arm * 1.2, gy)
      ctx.lineTo(gx + arm * 1.2, gy)
      ctx.moveTo(gx, gy - arm * 1.2)
      ctx.lineTo(gx, gy + arm * 1.2)
    }
    ctx.stroke()
    ctx.lineCap = 'butt'
    ctx.fillStyle = palette.foreground
    ctx.font = `${BADGE.weight} ${br * LAYER_BADGE.text}px ${palette.font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(b.text, b.x + br * 1.8 + (b.w - br * 2.2) / 2, gy)
  }
}

/** MOCKUP (#1708): the mark of a line that breaks a rule: a cross on a small disc, the same size on screen at any zoom. */
export function cross(
  ctx: CanvasRenderingContext2D,
  at: { x: number; y: number },
  k: number,
  {
    colour,
    card,
    count = 1,
    text = colour,
    font = 'sans-serif',
  }: { colour: string; card: string; count?: number; text?: string; font?: string },
) {
  const r = 5.5 / Math.sqrt(Math.max(k, 0.35))
  const arm = r * 0.5
  // MOCKUP (#1708): a line that stands for several connections (its ends folded) carries their count beside the
  // cross, on one pill
  const label = count > 1 ? String(count) : ''
  ctx.font = `700 ${r * 1.25}px ${font}`
  const extra = label ? ctx.measureText(label).width + r * 0.9 : 0
  ctx.fillStyle = card
  ctx.strokeStyle = colour
  ctx.lineWidth = r * 0.28
  ctx.beginPath()
  if (label) ctx.roundRect(at.x - r, at.y - r, r * 2 + extra, r * 2, r)
  else ctx.arc(at.x, at.y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  if (label) {
    ctx.fillStyle = text
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, at.x + r * 1.05, at.y + r * 0.05)
  }
  ctx.lineWidth = r * 0.34
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(at.x - arm, at.y - arm)
  ctx.lineTo(at.x + arm, at.y + arm)
  ctx.moveTo(at.x + arm, at.y - arm)
  ctx.lineTo(at.x - arm, at.y + arm)
  ctx.stroke()
  ctx.lineCap = 'butt'
}

/**
 * MOCKUP (#1708): where the marks of the lines to remove sit (the cross and its count, half way along), as discs the
 * names keep clear of, so no name covers a line's count.
 */
export function layerMarks(links: readonly ViewLink[], k: number) {
  const r = 5.5 / Math.sqrt(Math.max(k, 0.35))
  return links.flatMap((l) => {
    const [a, b] = [l.source, l.target]
    if (l.layer !== 'to-remove' || l.tree || typeof a === 'string' || typeof b === 'string')
      return []
    const from = { x: a.x ?? 0, y: a.y ?? 0 }
    const to = { x: b.x ?? 0, y: b.y ?? 0 }
    const at = pointAt(from, controlPoint(from, to, bendOf({})), to, 0.5)
    const digits = l.count > 1 ? String(l.count).length : 0
    // the pill runs to the right of the cross: its middle and half its width
    return [{ x: at.x + r * digits * 0.35, y: at.y, r: r * (1 + digits * 0.4) }]
  })
}
