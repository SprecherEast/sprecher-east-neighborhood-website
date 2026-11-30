import { curveControl, curveSide, pointOnCurve } from './curve'
import { grownShare } from './drawNodes'
import type { ModelEdge } from './model'
import { mixColours } from './palette'
import { screenRadius, type Scene } from './scene'
import type { Dash } from './style'

const DASHES: Record<Dash, number[]> = { solid: [], long: [10, 6], dots: [1.5, 5] }
/** How fast the light travels along a line, in pixels a second, so a long line is not crossed in a flash */
const FLOW_SPEED = 70
/** Pixels between two sparks of light on one line */
const SPARK_GAP = 90

type Pt = { x: number; y: number }

function inView(scene: Scene, a: Pt, b: Pt) {
  const m = 40
  const { width, height } = scene
  return !(
    (a.x < -m && b.x < -m) ||
    (a.x > width + m && b.x > width + m) ||
    (a.y < -m && b.y < -m) ||
    (a.y > height + m && b.y > height + m)
  )
}

/** A line's width from what it is and how many relationships it stands for. */
function weightOf(scene: Scene, edge: ModelEdge): number {
  if (edge.type === 'contains') return Math.max(0.8, 2.2 - scene.model.depth[edge.to] * 0.45)
  return 0.8 + Math.min(Math.log2(edge.count) * 0.45, 2)
}

/**
 * A line at rest: thin, faint and close to neutral, so the parts read first and the web of relationships stays in the
 * background until a part is picked. Its layer's hue is kept, faintly, to match the legend.
 */
const QUIET = { share: 0.65, alpha: 0.16, lightAlpha: 0.22, maxWidth: 1.4, focusDim: 0.5 }

export function drawEdges(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { model, points, camera, palette, styles, focus, focusNode, route } = scene
  // the route's relationships, as the line objects on screen (a route opens the folds along it, so they are its own)
  const routeEdges = new Set((route?.edges ?? []).map((i) => model.edges[i]))
  const screen = (i: number): Pt => ({
    x: points.x[i] * camera.k + camera.tx,
    y: points.y[i] * camera.k + camera.ty,
  })
  // quiet lines are batched by look (colour, dash, weight, opacity): one path and one stroke each
  const batches = new Map<
    string,
    { colour: string; dash: Dash; width: number; alpha: number; items: ModelEdge[] }
  >()
  const strong: ModelEdge[] = []
  for (const edge of scene.edges) {
    const a = screen(edge.from)
    const b = screen(edge.to)
    if (!inView(scene, a, b)) continue
    if (edge.from === focusNode || edge.to === focusNode || routeEdges.has(edge)) {
      strong.push(edge)
      continue
    }
    const structure = edge.layer === 'structure'
    const token = structure
      ? styles.nodes[model.nodes[edge.to].type].token
      : styles.layers[edge.layer].token
    const dash = structure ? 'solid' : styles.layers[edge.layer].dash
    const width = Math.min(weightOf(scene, edge) * 0.7, QUIET.maxWidth)
    const entrance = Math.min(grownShare(scene, edge.from), grownShare(scene, edge.to))
    const dim = focus ? QUIET.focusDim : 1
    const alpha = (palette.dark ? QUIET.alpha : QUIET.lightAlpha) * dim * entrance
    const key = `${token}|${dash}|${width.toFixed(1)}|${alpha.toFixed(2)}`
    const batch = batches.get(key) ?? {
      colour: mixColours(palette.tokens[token], palette.muted, QUIET.share),
      dash,
      width,
      alpha,
      items: [],
    }
    batch.items.push(edge)
    batches.set(key, batch)
  }
  for (const batch of batches.values()) {
    ctx.globalAlpha = batch.alpha
    ctx.strokeStyle = batch.colour
    ctx.lineWidth = batch.width
    ctx.setLineDash(DASHES[batch.dash])
    ctx.beginPath()
    for (const edge of batch.items) pathOf(ctx, screen(edge.from), screen(edge.to), edge)
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.lineCap = 'round'
  for (const edge of strong)
    drawStrong(ctx, scene, edge, screen(edge.from), screen(edge.to), routeEdges)
  ctx.lineCap = 'butt'
  // close up, every relationship shows which way it points, faintly; further out at rest, none does
  if (camera.k >= 1.4 && !focus) {
    ctx.globalAlpha = 0.35
    for (const edge of scene.edges) {
      if (edge.type === 'contains') continue
      const a = screen(edge.from)
      const b = screen(edge.to)
      if (inView(scene, a, b)) arrowHead(ctx, scene, a, b, edge, palette.muted, 5)
    }
  }
  ctx.globalAlpha = 1
}

/** A line touching the part in focus: brighter and thicker over a soft glow, with its direction shown. */
function drawStrong(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  edge: ModelEdge,
  a: Pt,
  b: Pt,
  routeEdges: ReadonlySet<ModelEdge>,
) {
  const { model, styles, palette } = scene
  const structure = edge.layer === 'structure'
  const token = structure
    ? styles.nodes[model.nodes[edge.to].type].token
    : styles.layers[edge.layer].token
  const colour = palette.tokens[token]
  const onRoute = routeEdges.has(edge)
  const width = weightOf(scene, edge) + (onRoute ? 2.4 : 1.4)
  ctx.strokeStyle = onRoute ? palette.foreground : colour
  // the glow under it
  ctx.globalAlpha = 0.18
  ctx.lineWidth = width + 6
  ctx.beginPath()
  pathOf(ctx, a, b, edge)
  ctx.stroke()
  ctx.globalAlpha = 0.95
  ctx.lineWidth = width
  const dash = structure ? DASHES.solid : DASHES[styles.layers[edge.layer].dash]
  ctx.setLineDash(dash)
  // the dashes travel along the line, the way the relationship points
  ctx.lineDashOffset = scene.motion && dash.length > 0 ? -scene.time * 24 : 0
  ctx.beginPath()
  pathOf(ctx, a, b, edge)
  ctx.stroke()
  ctx.lineDashOffset = 0
  ctx.setLineDash([])
  if (structure) return
  arrowHead(ctx, scene, a, b, edge, onRoute ? palette.foreground : colour, 9)
  if (scene.motion) sparks(ctx, a, b, edge, scene.time, palette.highlight, colour)
}

function pathOf(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, edge: ModelEdge) {
  const c = curveControl(a.x, a.y, b.x, b.y, curveSide(edge.from, edge.to))
  ctx.moveTo(a.x, a.y)
  ctx.quadraticCurveTo(c.x, c.y, b.x, b.y)
}

function arrowHead(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  a: Pt,
  b: Pt,
  edge: ModelEdge,
  colour: string,
  size: number,
) {
  const c = curveControl(a.x, a.y, b.x, b.y, curveSide(edge.from, edge.to))
  const radius = screenRadius(scene.radii[edge.to], scene.camera.k)
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length < radius * 3) return
  const angle = Math.atan2(b.y - c.y, b.x - c.x)
  const tip = { x: b.x - Math.cos(angle) * (radius + 3), y: b.y - Math.sin(angle) * (radius + 3) }
  ctx.fillStyle = colour
  ctx.beginPath()
  ctx.moveTo(tip.x, tip.y)
  ctx.lineTo(tip.x - Math.cos(angle - 0.42) * size, tip.y - Math.sin(angle - 0.42) * size)
  ctx.lineTo(tip.x - Math.cos(angle) * size * 0.65, tip.y - Math.sin(angle) * size * 0.65)
  ctx.lineTo(tip.x - Math.cos(angle + 0.42) * size, tip.y - Math.sin(angle + 0.42) * size)
  ctx.closePath()
  ctx.fill()
}

/**
 * Sparks of light that run along the line from the part that uses to the part it uses, each with a short tail, at
 * one steady speed on the screen, so the direction of a relationship can be read at a glance.
 */
function sparks(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  edge: ModelEdge,
  time: number,
  core: string,
  colour: string,
) {
  const c = curveControl(a.x, a.y, b.x, b.y, curveSide(edge.from, edge.to))
  const length = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
  const count = Math.max(1, Math.floor(length / SPARK_GAP))
  const run = (time * FLOW_SPEED) / length
  for (let i = 0; i < count; i++) {
    const t = (run + i / count) % 1
    // fades in as it leaves and out as it arrives
    const fade = Math.min(1, t * 6, (1 - t) * 6)
    for (let tail = 3; tail >= 0; tail--) {
      const p = pointOnCurve(a, c, b, Math.max(0, t - tail * (6 / length)))
      ctx.globalAlpha = fade * (tail === 0 ? 1 : 0.35 - tail * 0.08)
      ctx.fillStyle = tail === 0 ? core : colour
      ctx.beginPath()
      ctx.arc(p.x, p.y, tail === 0 ? 2.6 : 2.2 - tail * 0.3, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
