import type { Palette } from './palette'
import { withAlpha } from './palette'

/** The dot grid behind the map, to the agreed spec: dots every 70 world units, shown once zoomed in far enough. */
export const GRID = { step: 70, minK: 0.22, alpha: 0.07, ramp: 3, radius: 1.3 }

/** The grid's alpha at zoom `k`: none below `minK`, rising to full over a third of a zoom step. */
export const gridAlpha = (k: number) =>
  k < GRID.minK ? 0 : GRID.alpha * Math.min(1, Math.max(0, (k - GRID.minK) * GRID.ramp))

export type World = { x0: number; y0: number; x1: number; y1: number }

/** The grid dots inside `view`, in graph units, row by row. */
export function gridDots(view: World): { x: number; y: number }[] {
  const dots: { x: number; y: number }[] = []
  const first = (v: number) => Math.ceil(v / GRID.step) * GRID.step || 0
  for (let y = first(view.y0); y <= view.y1; y += GRID.step)
    for (let x = first(view.x0); x <= view.x1; x += GRID.step) dots.push({ x, y })
  return dots
}

/** The part of the graph the canvas shows, from its transform. */
export function worldOf(ctx: CanvasRenderingContext2D): World {
  const t = ctx.getTransform()
  return {
    x0: -t.e / t.a,
    y0: -t.f / t.d,
    x1: (ctx.canvas.width - t.e) / t.a,
    y1: (ctx.canvas.height - t.f) / t.d,
  }
}

/** Draws the grid under the map, in the theme's muted colour. */
export function drawGrid(ctx: CanvasRenderingContext2D, k: number, view: World, palette: Palette) {
  const alpha = gridAlpha(k)
  if (alpha <= 0) return
  ctx.fillStyle = withAlpha(palette.muted, alpha)
  ctx.beginPath()
  for (const { x, y } of gridDots(view)) {
    ctx.moveTo(x + GRID.radius / k, y)
    ctx.arc(x, y, GRID.radius / k, 0, Math.PI * 2)
  }
  ctx.fill()
}
