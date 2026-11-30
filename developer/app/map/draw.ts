import { drawEdges } from './drawEdges'
import { drawLabels } from './drawLabels'
import { drawNodes } from './drawNodes'
import { clamp01, type Scene } from './scene'

const DOT_STEP = 48

export type { Scene } from './scene'

/** One frame of the map: the background, the grid of dots, the lines, the nodes and then their names. */
export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  drawBackground(ctx, scene)
  drawDots(ctx, scene)
  drawEdges(ctx, scene)
  drawNodes(ctx, scene)
  drawLabels(ctx, scene)
  ctx.globalAlpha = 1
}

function drawBackground(ctx: CanvasRenderingContext2D, { width, height, palette }: Scene) {
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.background
  ctx.fillRect(0, 0, width, height)
  // a soft glow, lighter and brighter off-centre, falling to the page colour at the edges
  const glow = ctx.createRadialGradient(
    width * 0.42,
    height * 0.38,
    0,
    width * 0.42,
    height * 0.38,
    Math.max(width, height) * 0.8,
  )
  glow.addColorStop(0, palette.primary)
  glow.addColorStop(1, palette.background)
  ctx.globalAlpha = palette.dark ? 0.2 : 0.1
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  ctx.globalAlpha = 1
}

function drawDots(ctx: CanvasRenderingContext2D, { camera, width, height, palette }: Scene) {
  const fade = clamp01((camera.k - 0.1) / 0.3)
  if (fade <= 0) return
  let step = DOT_STEP
  while (step * camera.k < 16) step *= 2
  const first = {
    x: Math.floor(-camera.tx / camera.k / step) * step,
    y: Math.floor(-camera.ty / camera.k / step) * step,
  }
  ctx.globalAlpha = 0.35 * fade
  ctx.fillStyle = palette.muted
  for (let wx = first.x; wx * camera.k + camera.tx < width; wx += step) {
    for (let wy = first.y; wy * camera.k + camera.ty < height; wy += step) {
      ctx.fillRect(wx * camera.k + camera.tx - 0.75, wy * camera.k + camera.ty - 0.75, 1.5, 1.5)
    }
  }
  ctx.globalAlpha = 1
}
