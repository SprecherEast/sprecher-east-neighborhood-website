import {
  angleAt,
  ARROW_AT,
  ARROW_BACK_AT,
  arrowSize,
  bendOf,
  controlPoint,
  dashFor,
  dashOffsetAt,
  drawnAlpha,
  hotAlpha,
  hotWidth,
  isHot,
  lineAlpha,
  lineWidthOf,
  marches,
  particlesOf,
  PARTICLE_RADIUS,
  pointAt,
  screenWidth,
  treeAlpha,
  treeWidth,
  TRACE,
  isCalm,
} from './lineSpec'
import { nodeColour, type Look } from './paint2d'
import { mixColours, withAlpha } from './palette'
import type { Styles } from './style'
import type { ViewLink, ViewNode } from './view'

/** MOCKUP (#1708): a layer line at rest keeps its full strength (3:1 or more on the map), and is never wider than 3. */
const LAYER_CALM = 1
const LAYER_MAX_WIDTH = 3

/** What a line needs from the moment: the look, the styles, how strong and how grown each node is. */
export type LineInput = {
  look: Look
  styles: Styles
  /** Light and marching dashes run (motion allowed and the reader active) */
  animate: boolean
  dim: (id: string) => number
  ap: (id: string) => number
}

/** The colour of a relationship line: its layer's; a line of the drill-down takes the colour of what it opens. */
function lineColour(link: ViewLink, b: ViewNode, input: LineInput): string {
  if (link.tree) return nodeColour(b, input.look)
  const { palette } = input.look
  return palette.tokens[input.styles.layers[link.layer]?.token ?? 'primary']
}

/**
 * Draws one line to the agreed spec (`lineSpec.ts`): a quadratic curve, in its layer's colour, with its dashes
 * (marching only on a hot line), the arrowhead of a way to follow and the light that runs along a hot line; a traced
 * path's line over a warm glow. Drawn in graph units, widths damped with the zoom.
 */
export function drawLine(
  ctx: CanvasRenderingContext2D,
  link: ViewLink,
  k: number,
  input: LineInput,
  now: number,
) {
  const a = link.source
  const b = link.target
  if (typeof a === 'string' || typeof b === 'string') return
  if (a.x === undefined || a.y === undefined || b.x === undefined || b.y === undefined) return
  const { focus, palette } = input.look
  const type = input.styles.layers[link.layer]?.type ?? 'other'
  const traced = focus?.traced === true && focus.links.has(link.key)
  const hot = isHot(link.key, focus)
  const aps = [input.ap(a.id), input.ap(b.id)] as const
  const dims = [input.dim(a.id), input.dim(b.id)] as const
  const from = { x: a.x, y: a.y }
  const to = { x: b.x, y: b.y }
  const c = controlPoint(from, to, bendOf({ tree: link.tree, traced }))
  const colour = traced ? palette.tokens['chart-5'] : lineColour(link, b, input)

  let alpha = link.tree ? treeAlpha(a.level) : lineAlpha(type)
  if (hot) alpha = hotAlpha(alpha)
  // MOCKUP (#1708): the two architecture layers are never calm, so a switched-on layer reads at the opening
  const layerLine = type === 'violation' || type === 'todo'
  const calm = isCalm({ tree: link.tree, fromLevel: a.level, focus })
  const drawn = traced
    ? Math.min(...aps) <= 0.01
      ? 0
      : TRACE.alpha
    : drawnAlpha({ alpha, dims, aps, calm: calm && !layerLine }) *
      (calm && layerLine ? LAYER_CALM : 1)
  if (drawn <= 0) return

  const base = link.tree
    ? treeWidth(a.level)
    : layerLine
      ? Math.min(lineWidthOf(type, link.count, link.layer), LAYER_MAX_WIDTH)
      : lineWidthOf(type, link.count, link.layer)
  const width = hot ? hotWidth(base) : base
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.quadraticCurveTo(c.x, c.y, to.x, to.y)
  if (traced) {
    ctx.strokeStyle = withAlpha(colour, TRACE.glowAlpha)
    ctx.lineWidth = TRACE.glowWidth / Math.sqrt(k)
    ctx.stroke()
  }
  ctx.strokeStyle = withAlpha(colour, drawn)
  ctx.lineWidth = traced ? TRACE.width / Math.sqrt(k) : screenWidth(width, k)
  const dash = link.tree || traced ? [] : dashFor(type, k)
  ctx.setLineDash(dash)
  ctx.lineDashOffset =
    input.animate && marches(hot, type) && dash.length > 0 ? dashOffsetAt(now, k) : 0
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineDashOffset = 0

  if (layerLine && !link.tree && !traced) {
    const fill = withAlpha(colour, drawn)
    if (type === 'violation') {
      arrow(ctx, { from, c, to }, ARROW_AT + 0.12, false, [width, k], fill)
      cross(ctx, pointAt(from, c, to, 0.5), k, {
        colour: fill,
        card: withAlpha(palette.card, drawn),
      })
    } else if (link.kind === 'implements')
      openArrow(ctx, { from, c, to }, [width, k], {
        stroke: fill,
        card: withAlpha(palette.card, drawn),
      })
    else stickArrow(ctx, { from, c, to }, [width, k], fill)
  }
  if (type === 'flow' && !link.tree && !traced) {
    arrow(ctx, { from, c, to }, ARROW_AT, false, [width, k], withAlpha(colour, drawn))
    if (link.twoWay)
      arrow(ctx, { from, c, to }, ARROW_BACK_AT, true, [width, k], withAlpha(colour, drawn))
  }
  if (input.animate && (hot || traced))
    particles(ctx, { from, c, to }, k, now, {
      colour: traced ? mixColours(colour, palette.highlight, 0.6) : colour,
      // a way to follow, and a traced path, carry light only in their own direction
      both: !traced && type !== 'flow',
    })
}

type Curve = {
  from: { x: number; y: number }
  c: { x: number; y: number }
  to: { x: number; y: number }
}

/** An arrowhead of a way to follow: a triangle at `t` along the line, pointing toward its target, or back if `back`. */
function arrow(
  ctx: CanvasRenderingContext2D,
  { from, c, to }: Curve,
  t: number,
  back: boolean,
  [width, k]: [number, number],
  fill: string,
) {
  const at = pointAt(from, c, to, t)
  const angle = angleAt(from, c, to, t) + (back ? Math.PI : 0)
  const size = arrowSize(width, k)
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(at.x + Math.cos(angle) * size, at.y + Math.sin(angle) * size)
  ctx.lineTo(at.x + Math.cos(angle + 2.5) * size, at.y + Math.sin(angle + 2.5) * size)
  ctx.lineTo(at.x + Math.cos(angle - 2.5) * size, at.y + Math.sin(angle - 2.5) * size)
  ctx.closePath()
  ctx.fill()
}

/** MOCKUP (#1708): the mark of a line that breaks a rule: a cross on a small disc, the same size on screen at any zoom. */
function cross(
  ctx: CanvasRenderingContext2D,
  at: { x: number; y: number },
  k: number,
  { colour, card }: { colour: string; card: string },
) {
  const r = 5.5 / Math.sqrt(Math.max(k, 0.35))
  const arm = r * 0.5
  ctx.fillStyle = card
  ctx.strokeStyle = colour
  ctx.lineWidth = r * 0.28
  ctx.beginPath()
  ctx.arc(at.x, at.y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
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
 * MOCKUP (#1708): the head of a planned line: an open triangle near its target, as UML draws a realization (a dashed
 * line with a hollow head pointing at the interface it implements).
 */
function openArrow(
  ctx: CanvasRenderingContext2D,
  { from, c, to }: Curve,
  [width, k]: [number, number],
  { stroke, card }: { stroke: string; card: string },
) {
  const at = pointAt(from, c, to, 0.72)
  const angle = angleAt(from, c, to, 0.72)
  const size = arrowSize(width, k) * 1.15
  const corner = (turn: number) => ({
    x: at.x + Math.cos(angle + turn) * size,
    y: at.y + Math.sin(angle + turn) * size,
  })
  const [tip, left, right] = [corner(0), corner(2.5), corner(-2.5)]
  ctx.setLineDash([])
  ctx.fillStyle = card
  ctx.strokeStyle = stroke
  ctx.lineWidth = size * 0.28
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(tip.x, tip.y)
  ctx.lineTo(left.x, left.y)
  ctx.lineTo(right.x, right.y)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.lineJoin = 'miter'
}

/** MOCKUP (#1708): the open stick head of a planned use or binding, as UML draws a dependency. */
function stickArrow(
  ctx: CanvasRenderingContext2D,
  { from, c, to }: Curve,
  [width, k]: [number, number],
  stroke: string,
) {
  const at = pointAt(from, c, to, 0.72)
  const angle = angleAt(from, c, to, 0.72)
  const size = arrowSize(width, k) * 1.15
  ctx.setLineDash([])
  ctx.strokeStyle = stroke
  ctx.lineWidth = size * 0.28
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(at.x + Math.cos(angle + 2.5) * size, at.y + Math.sin(angle + 2.5) * size)
  ctx.lineTo(at.x + Math.cos(angle) * size, at.y + Math.sin(angle) * size)
  ctx.lineTo(at.x + Math.cos(angle - 2.5) * size, at.y + Math.sin(angle - 2.5) * size)
  ctx.stroke()
  ctx.lineCap = 'butt'
}

/** The light that runs along a hot line: three dots each way, or one way where `both` is false. */
function particles(
  ctx: CanvasRenderingContext2D,
  { from, c, to }: Curve,
  k: number,
  now: number,
  { colour, both }: { colour: string; both: boolean },
) {
  for (const direction of both ? ([1, -1] as const) : ([1] as const))
    for (const dot of particlesOf(now, direction)) {
      const at = pointAt(from, c, to, dot.t)
      ctx.fillStyle = withAlpha(colour, dot.alpha)
      ctx.beginPath()
      ctx.arc(at.x, at.y, PARTICLE_RADIUS(k), 0, Math.PI * 2)
      ctx.fill()
    }
}
