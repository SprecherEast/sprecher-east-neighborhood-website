import { curveControl, curveSide, pointOnCurve } from './curve'
import type { ModelEdge } from './model'
import { screenRadius, type Scene } from './scene'
import type { Dash } from './style'

const DASHES: Record<Dash, number[]> = { solid: [], long: [10, 6], dots: [1.5, 5] }

type Drawn = { edge: ModelEdge; index: number }

function visibleEdges(scene: Scene): Drawn[] {
  const { model, shown, layersOn } = scene
  const out: Drawn[] = []
  model.edges.forEach((edge, index) => {
    if (!shown[edge.from] || !shown[edge.to]) return
    if (edge.layer !== 'structure' && !layersOn.has(edge.layer)) return
    if (edge.layer === 'structure' && !layersOn.has('structure')) return
    out.push({ edge, index })
  })
  return out
}

function inView(scene: Scene, ax: number, ay: number, bx: number, by: number) {
  const m = 40
  const { width, height } = scene
  return !(
    (ax < -m && bx < -m) ||
    (ax > width + m && bx > width + m) ||
    (ay < -m && by < -m) ||
    (ay > height + m && by > height + m)
  )
}

export function drawEdges(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { model, points, camera, palette, styles, focus, selected, route } = scene
  const routeEdges = new Set(route?.edges ?? [])
  const drawn = visibleEdges(scene)
  const screen = (i: number) => ({
    x: points.x[i] * camera.k + camera.tx,
    y: points.y[i] * camera.k + camera.ty,
  })
  // quiet edges are batched by look (colour, dash, weight): one path and one stroke for each
  const batches = new Map<
    string,
    { colour: string; dash: Dash; width: number; alpha: number; items: Drawn[] }
  >()
  const strong: Drawn[] = []
  for (const item of drawn) {
    const { edge, index } = item
    const a = screen(edge.from)
    const b = screen(edge.to)
    if (!inView(scene, a.x, a.y, b.x, b.y)) continue
    const touchesFocus = selected >= 0 && (edge.from === selected || edge.to === selected)
    if (touchesFocus || routeEdges.has(index)) {
      strong.push(item)
      continue
    }
    const structure = edge.layer === 'structure'
    const childStyle = styles.nodes[model.nodes[edge.to].type]
    const token = structure ? childStyle.token : styles.layers[edge.layer].token
    const dash = structure ? 'solid' : styles.layers[edge.layer].dash
    const weight = structure
      ? Math.max(0.7, 2.4 - model.depth[edge.to] * 0.5)
      : 0.9 + Math.min(Math.log2(edge.count) * 0.5, 1.6)
    const dim = focus && !(focus.has(edge.from) && focus.has(edge.to)) ? 0.35 : 1
    const alpha = (structure ? 0.5 : 0.55) * dim
    const key = `${token}|${dash}|${weight.toFixed(1)}|${alpha.toFixed(2)}`
    const batch = batches.get(key) ?? {
      colour: palette.tokens[token],
      dash,
      width: weight,
      alpha,
      items: [],
    }
    batch.items.push(item)
    batches.set(key, batch)
  }
  for (const batch of batches.values()) {
    ctx.globalAlpha = batch.alpha
    ctx.strokeStyle = batch.colour
    ctx.lineWidth = batch.width
    ctx.setLineDash(DASHES[batch.dash])
    ctx.beginPath()
    for (const { edge } of batch.items) pathOf(ctx, screen(edge.from), screen(edge.to), edge)
    ctx.stroke()
  }
  ctx.setLineDash([])
  for (const { edge, index } of strong) {
    const a = screen(edge.from)
    const b = screen(edge.to)
    const structure = edge.layer === 'structure'
    const style = styles.layers[edge.layer]
    const token = structure ? styles.nodes[model.nodes[edge.to].type].token : style.token
    const onRoute = routeEdges.has(index)
    ctx.globalAlpha = 0.95
    ctx.strokeStyle = onRoute ? palette.foreground : palette.tokens[token]
    ctx.lineWidth = (onRoute ? 3.4 : 2.2) + Math.min(Math.log2(edge.count) * 0.4, 1.4)
    const dash = structure ? DASHES.solid : DASHES[style.dash]
    ctx.setLineDash(dash)
    // the dashes travel along the line, in the direction of the relationship
    ctx.lineDashOffset = scene.motion && dash.length > 0 ? -scene.time * 24 : 0
    ctx.beginPath()
    pathOf(ctx, a, b, edge)
    ctx.stroke()
    ctx.lineDashOffset = 0
    ctx.setLineDash([])
    if (!structure) arrowHead(ctx, scene, a, b, edge, palette.tokens[token])
    if (scene.motion && !structure)
      travellingDots(ctx, a, b, edge, scene.time, palette.foreground, index)
  }
  // an arrow on every other relationship once the view is close enough to read it
  if (camera.k >= 0.6) {
    ctx.globalAlpha = 0.7
    for (const { edge } of drawn) {
      if (
        edge.type === 'contains' ||
        (selected >= 0 && (edge.from === selected || edge.to === selected))
      )
        continue
      const a = screen(edge.from)
      const b = screen(edge.to)
      if (!inView(scene, a.x, a.y, b.x, b.y)) continue
      arrowHead(ctx, scene, a, b, edge, palette.tokens[styles.layers[edge.layer].token])
    }
  }
  ctx.globalAlpha = 1
}

function pathOf(
  ctx: CanvasRenderingContext2D,
  a: { x: number; y: number },
  b: { x: number; y: number },
  edge: ModelEdge,
) {
  const c = curveControl(a.x, a.y, b.x, b.y, curveSide(edge.from, edge.to))
  ctx.moveTo(a.x, a.y)
  ctx.quadraticCurveTo(c.x, c.y, b.x, b.y)
}

function arrowHead(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  a: { x: number; y: number },
  b: { x: number; y: number },
  edge: ModelEdge,
  colour: string,
) {
  const c = curveControl(a.x, a.y, b.x, b.y, curveSide(edge.from, edge.to))
  const radius = screenRadius(scene.styles.nodes[scene.model.nodes[edge.to].type], scene.camera.k)
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length < radius * 3) return
  const angle = Math.atan2(b.y - c.y, b.x - c.x)
  const tip = { x: b.x - Math.cos(angle) * (radius + 2), y: b.y - Math.sin(angle) * (radius + 2) }
  const size = 6
  ctx.fillStyle = colour
  ctx.beginPath()
  ctx.moveTo(tip.x, tip.y)
  ctx.lineTo(tip.x - Math.cos(angle - 0.45) * size, tip.y - Math.sin(angle - 0.45) * size)
  ctx.lineTo(tip.x - Math.cos(angle + 0.45) * size, tip.y - Math.sin(angle + 0.45) * size)
  ctx.closePath()
  ctx.fill()
}

function travellingDots(
  ctx: CanvasRenderingContext2D,
  a: { x: number; y: number },
  b: { x: number; y: number },
  edge: ModelEdge,
  time: number,
  colour: string,
  seed: number,
) {
  const c = curveControl(a.x, a.y, b.x, b.y, curveSide(edge.from, edge.to))
  ctx.fillStyle = colour
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.35 + i / 3 + seed * 0.137) % 1
    const p = pointOnCurve(a, c, b, t)
    ctx.beginPath()
    ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
}
