import { drawEdges } from './drawEdges'
import { drawLabels } from './drawLabels'
import { drawNodes } from './drawNodes'
import { withAlpha, type Palette } from './palette'
import { clamp01, type Scene } from './scene'

const DOT_STEP = 48

export type { Scene } from './scene'

/** One frame of the map: the background, the dots, the modules' territories, the lines, the nodes and their names. */
export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  drawBackground(ctx, scene)
  drawDots(ctx, scene)
  drawTerritories(ctx, scene)
  drawEdges(ctx, scene)
  drawNodes(ctx, scene)
  drawLabels(ctx, scene)
  ctx.globalAlpha = 1
}

let backdrop: { key: string; canvas: HTMLCanvasElement } | null = null

/**
 * The page colour with two soft pools of light, one in the theme's primary colour toward the upper left and one in
 * a second theme colour toward the lower right, and the edges falling away: drawn once per size and theme.
 */
function backdropFor(width: number, height: number, palette: Palette): HTMLCanvasElement | null {
  const key = `${width}x${height}|${palette.background}|${palette.primary}|${palette.tokens['chart-2']}`
  if (backdrop?.key === key) return backdrop.canvas
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const span = Math.max(width, height)
  ctx.fillStyle = palette.background
  ctx.fillRect(0, 0, width, height)
  const pool = (cx: number, cy: number, reach: number, colour: string, strength: number) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach)
    g.addColorStop(0, withAlpha(colour, strength))
    g.addColorStop(0.5, withAlpha(colour, strength * 0.35))
    g.addColorStop(1, withAlpha(colour, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
  }
  const dark = palette.dark
  pool(width * 0.36, height * 0.3, span * 0.75, palette.primary, dark ? 0.26 : 0.1)
  pool(width * 0.8, height * 0.85, span * 0.6, palette.tokens['chart-2'], dark ? 0.16 : 0.07)
  if (dark) {
    const edge = ctx.createRadialGradient(
      width / 2,
      height / 2,
      span * 0.35,
      width / 2,
      height / 2,
      span * 0.85,
    )
    edge.addColorStop(0, withAlpha(palette.background, 0))
    edge.addColorStop(1, withAlpha(palette.background, 0.85))
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, width, height)
  }
  backdrop = { key, canvas }
  return canvas
}

function drawBackground(ctx: CanvasRenderingContext2D, { width, height, palette }: Scene) {
  ctx.globalAlpha = 1
  const canvas = backdropFor(width, height, palette)
  if (canvas) ctx.drawImage(canvas, 0, 0, width, height)
  else {
    ctx.fillStyle = palette.background
    ctx.fillRect(0, 0, width, height)
  }
}

function drawDots(ctx: CanvasRenderingContext2D, { camera, width, height, palette }: Scene) {
  const fade = clamp01((camera.k - 0.1) / 0.3)
  if (fade <= 0) return
  let step = DOT_STEP
  while (step * camera.k < 20) step *= 2
  const first = {
    x: Math.floor(-camera.tx / camera.k / step) * step,
    y: Math.floor(-camera.ty / camera.k / step) * step,
  }
  ctx.globalAlpha = (palette.dark ? 0.22 : 0.3) * fade
  ctx.fillStyle = palette.muted
  for (let wx = first.x; wx * camera.k + camera.tx < width; wx += step) {
    for (let wy = first.y; wy * camera.k + camera.ty < height; wy += step) {
      ctx.fillRect(wx * camera.k + camera.tx - 0.6, wy * camera.k + camera.ty - 0.6, 1.2, 1.2)
    }
  }
  ctx.globalAlpha = 1
}

/**
 * Each open module sits on a soft pool of its own colour, reaching just past its parts, so the clusters read as
 * places before any name does.
 */
function drawTerritories(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { model, shown, points, camera, palette } = scene
  const sums = new Map<string, { x: number; y: number; n: number }>()
  for (let i = 0; i < model.nodes.length; i++) {
    const key = model.moduleOf[i]
    if (!shown[i] || key === '' || Number.isNaN(points.x[i])) continue
    const s = sums.get(key) ?? { x: 0, y: 0, n: 0 }
    s.x += points.x[i]
    s.y += points.y[i]
    s.n++
    sums.set(key, s)
  }
  const reach = new Map<string, number>()
  for (let i = 0; i < model.nodes.length; i++) {
    const s = sums.get(model.moduleOf[i])
    if (!shown[i] || !s || s.n < 3) continue
    const d = Math.hypot(points.x[i] - s.x / s.n, points.y[i] - s.y / s.n) + scene.radii[i]
    reach.set(model.moduleOf[i], Math.max(reach.get(model.moduleOf[i]) ?? 0, d))
  }
  const strength = palette.dark ? 0.13 : 0.08
  for (const [key, far] of reach) {
    const s = sums.get(key)
    const token = scene.moduleTokens.get(key)
    if (!s || !token) continue
    const x = (s.x / s.n) * camera.k + camera.tx
    const y = (s.y / s.n) * camera.k + camera.ty
    const r = Math.max((far + 40) * camera.k, 24)
    if (x + r < 0 || y + r < 0 || x - r > scene.width || y - r > scene.height) continue
    const colour = palette.tokens[token]
    const pool = ctx.createRadialGradient(x, y, 0, x, y, r)
    pool.addColorStop(0, withAlpha(colour, strength))
    pool.addColorStop(0.7, withAlpha(colour, strength * 0.6))
    pool.addColorStop(1, withAlpha(colour, 0))
    ctx.globalAlpha = scene.focus ? 0.5 : 1
    ctx.fillStyle = pool
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}
