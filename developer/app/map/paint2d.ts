import type { Rect } from './fitView'
import type { Focus } from './focus'
import { kindByKey, kindColour } from './kinds'
import {
  BADGE,
  badgeCentre,
  badgeRadius,
  badgeText,
  GLOW,
  glowAlpha,
  glowPulse,
  glowReach,
  HUB,
  layerBadges,
  NOTE_STROKE,
  PIN,
  polygonPoints,
  RING,
  ringDashOffset,
  shapeOf,
  SQUARES,
  stepMarker,
  watchDot,
  type Shape,
} from './nodeSpec'
import { isPinned } from './pins'
import { mixColours, withAlpha, type Palette } from './palette'
import type { ViewNode } from './view'

/** What the drawing needs to know about the moment: the theme, the areas' colours, the focus, the selection. */
export type Look = {
  palette: Palette
  /** The areas' colours, by `ViewNode.tone` (`spreadColours`) */
  areas: readonly string[]
  focus: Focus | null
  selected: string | null
  /** The node under the pointer, on the map or in a panel list: it wears a turning ring like the selected one */
  hovered?: string | null
  /** The part of the drawing nothing floats over now, in CSS pixels from its top left: names stay inside it */
  room?: () => Rect
  /** The mind map: its lines are calmer */
  radial?: boolean
}

/**
 * What changes from one frame to the next: the time, whether the ring and the glow move (motion allowed and the
 * reader active), how strong the node is (`dim`, 1 lit and `FADED` behind a focus), how far it has appeared (`ap`,
 * 0 to 1) and the size it is drawn at as a share of its own (`grow`, `easeOutBack` of `ap`: a little over 1 at its peak).
 */
export type Frame = {
  now: number
  animate: boolean
  dim?: number
  ap?: number
  grow?: number
}

/** The colour a node is drawn in: the centre in the theme's green, an endpoint or a table in its kind's, the rest in its domain's. */
export function nodeColour(node: ViewNode, look: Pick<Look, 'palette' | 'areas'>): string {
  if (node.level === 'root') return look.palette.primary
  if (node.level === 'part' && (node.kind === 'api' || node.kind === 'data'))
    return kindColour(kindByKey(node.kind), look.palette)
  return look.areas[node.tone % Math.max(1, look.areas.length)] ?? look.palette.primary
}

const circle = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
}

/** Traces a node's shape (`nodeSpec.ts`) as the current path. */
function traceShape(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number, r: number) {
  if (shape === 'circle') return circle(ctx, x, y, r)
  ctx.beginPath()
  if (shape === 'table' || shape === 'rule') {
    const { half, corner } = SQUARES[shape]
    const h = half * r
    ctx.roundRect(x - h, y - h, h * 2, h * 2, corner * h)
    return
  }
  polygonPoints(shape, x, y, r).forEach((p, i) =>
    i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y),
  )
  ctx.closePath()
}

/** The centre, the domains, the selected part and the parts of a traced path glow. */
const glows = (node: ViewNode, look: Look) =>
  node.level === 'root' ||
  node.level === 'module' ||
  node.id === look.selected ||
  (look.focus?.traced === true && look.focus.nodes.has(node.id))

/** The selected and the hovered part wear a turning ring. */
const marked = (node: ViewNode, look: Look) => node.id === look.selected || node.id === look.hovered

/**
 * Draws one node to the agreed spec: its glow (the centre, the domains, the selected part and a traced path's), its
 * body (a sphere of light for the centre and each part, in the shape of its kind; a ring round a faint fill for a
 * domain and an area), the count badge of a closed group, the marks (watch-outs, a pin, a workflow step) and the ring
 * of the selected or hovered part. Drawn at `dim * min(1, ap * 1.4)` of its strength and at `grow` of its size.
 */
export function drawNode(
  ctx: CanvasRenderingContext2D,
  node: ViewNode,
  k: number,
  look: Look,
  frame: Frame = { now: 0, animate: false },
) {
  const grow = frame.grow ?? 1
  const opacity = (frame.dim ?? 1) * Math.min(1, (frame.ap ?? 1) * 1.4)
  if (grow <= 0 || opacity <= 0) return
  const { palette } = look
  const [x, y] = [node.x ?? 0, node.y ?? 0]
  const r = node.radius * grow
  const colour = nodeColour(node, look)
  const root = node.level === 'root'
  const hub = node.level === 'module' || node.level === 'cluster'
  const selected = node.id === look.selected
  ctx.globalAlpha = opacity

  if (glows(node, look)) {
    const reach = glowReach(node.level, r, glowPulse(frame.now, x, frame.animate))
    const glow = ctx.createRadialGradient(x, y, r * GLOW.from, x, y, reach)
    glow.addColorStop(0, withAlpha(colour, glowAlpha({ selected, green: root })))
    glow.addColorStop(1, withAlpha(colour, 0))
    ctx.fillStyle = glow
    circle(ctx, x, y, reach)
    ctx.fill()
  }

  if (node.type === 'port') {
    // MOCKUP (#1708): a port: an open circle (UML's ball of a provided interface), its rim dashed while still to build
    const tone = palette.tokens['muted-foreground']
    ctx.fillStyle = palette.card
    circle(ctx, x, y, r)
    ctx.fill()
    ctx.strokeStyle = tone
    ctx.lineWidth = 2
    ctx.setLineDash(node.planned ? [3, 2.5] : [])
    circle(ctx, x, y, r)
    ctx.stroke()
    ctx.setLineDash([])
  } else if (hub) {
    const spec = HUB[node.level as 'module' | 'cluster']
    ctx.fillStyle = withAlpha(colour, spec.fill)
    circle(ctx, x, y, r)
    ctx.fill()
    ctx.strokeStyle = colour
    ctx.lineWidth = spec.stroke
    ctx.setLineDash(node.collapsed ? HUB.dash : [])
    circle(ctx, x, y, r)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = colour
    circle(ctx, x, y, r * HUB.dot)
    ctx.fill()
  } else {
    // lit from the upper left: the light lightened toward the theme's light, falling to the colour
    const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
    body.addColorStop(0, root ? palette.highlight : mixColours(colour, palette.highlight, 0.55))
    body.addColorStop(1, colour)
    ctx.fillStyle = body
    traceShape(ctx, shapeOf(node), x, y, r)
    ctx.fill()
    const rim = root ? HUB.centreStroke : node.kind === 'doc' ? NOTE_STROKE : null
    if (rim) {
      ctx.strokeStyle = withAlpha(palette.highlight, rim.alpha)
      ctx.lineWidth = rim.width
      ctx.stroke()
    }
  }

  if (node.step) drawStep(ctx, node.step, x, y, r, palette)
  if (hub && node.collapsed) drawBadge(ctx, node, k, colour, palette)
  if (hub) drawLayerBadges(ctx, node, k, palette)
  const watch = node.warns ? watchDot(r, k) : null
  if (watch) {
    ctx.fillStyle = palette.warning
    circle(ctx, x + watch.dx, y + watch.dy, watch.radius)
    ctx.fill()
  }
  if (isPinned(node)) {
    ctx.fillStyle = palette.highlight
    circle(ctx, x, y + r + PIN.gap, PIN.radius)
    ctx.fill()
  }
  if (marked(node, look)) {
    ctx.strokeStyle = selected ? palette.foreground : withAlpha(palette.foreground, RING.hover)
    ctx.lineWidth = RING.width / Math.sqrt(k)
    ctx.setLineDash(RING.dash)
    ctx.lineDashOffset = ringDashOffset(frame.now, frame.animate)
    circle(ctx, x, y, r + RING.gap)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.lineDashOffset = 0
  }
  ctx.globalAlpha = 1
}

/** The count of what a closed group holds, on a disc at its upper right. */
function drawBadge(
  ctx: CanvasRenderingContext2D,
  node: ViewNode,
  k: number,
  colour: string,
  palette: Palette,
) {
  const at = badgeCentre(node.x ?? 0, node.y ?? 0, node.radius)
  const br = badgeRadius(k)
  ctx.fillStyle = palette.card
  ctx.strokeStyle = colour
  ctx.lineWidth = BADGE.stroke
  circle(ctx, at.x, at.y, br)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = palette.foreground
  ctx.font = `${BADGE.weight} ${br * BADGE.text}px ${palette.font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(badgeText(node.size), at.x, at.y)
}

/** MOCKUP (#1708): the breaks to remove (a cross, a solid rim) and the ports to build (a plus, a dashed rim). */
function drawLayerBadges(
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
    ctx.lineWidth = BADGE.stroke * 1.2
    ctx.setLineDash(b.kind === 'builds' ? [2.5, 1.8] : [])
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
    ctx.font = `${BADGE.weight} ${br * BADGE.text}px ${palette.font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(b.text, b.x + br * 1.75 + (b.w - br * 2.1) / 2, gy)
  }
}

/** A workflow step: its number in the middle of the node, and a ring round one that needs the reader. */
function drawStep(
  ctx: CanvasRenderingContext2D,
  step: NonNullable<ViewNode['step']>,
  x: number,
  y: number,
  r: number,
  palette: Palette,
) {
  const marker = stepMarker(r, step.needsInput)
  ctx.fillStyle = palette.background
  ctx.font = `${marker.weight} ${marker.size}px ${palette.font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(step.number), x, y)
  if (!marker.ring) return
  ctx.strokeStyle = palette.highlight
  ctx.lineWidth = marker.ring.width
  circle(ctx, x, y, marker.ring.radius)
  ctx.stroke()
}
