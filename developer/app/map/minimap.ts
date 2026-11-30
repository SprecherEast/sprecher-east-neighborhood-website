import { fitBounds, screenToWorld, type Camera } from './camera'
import { boundsOf, type Points } from './arrange'
import type { MapModel } from './model'
import { withAlpha, type Palette } from './palette'
import type { StyleToken } from './style'

export type MinimapInput = {
  model: MapModel
  shown: readonly boolean[]
  points: Points
  camera: Camera
  width: number
  height: number
  palette: Palette
  /** Each node's radius in world units, so big nodes stand out here too */
  radii: Float64Array
  /** Each module's colour: the overview shows where the modules lie */
  moduleTokens: ReadonlyMap<string, StyleToken>
  dpr: number
}

type Rect = { x: number; y: number; w: number; h: number }

/** The part of `rect` inside a canvas of `w` x `h`, kept a pixel in so no edge of it is drawn half; null if none is. */
export function insideCanvas(rect: Rect, w: number, h: number): Rect | null {
  const left = Math.max(rect.x, 1)
  const top = Math.max(rect.y, 1)
  const right = Math.min(rect.x + rect.w, w - 1)
  const bottom = Math.min(rect.y + rect.h, h - 1)
  return right - left < 2 || bottom - top < 2
    ? null
    : { x: left, y: top, w: right - left, h: bottom - top }
}

/**
 * Draws the overview of the whole map, with the current view outlined. Returns the camera that maps world points
 * to the overview's own pixels, which a press on it uses to move the view; null while it has no size.
 */
export function drawMinimap(canvas: HTMLCanvasElement, input: MinimapInput): Camera | null {
  const ctx = canvas.getContext('2d')
  if (!ctx || canvas.clientWidth === 0) return null
  const { dpr, points, shown, model, palette } = input
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const world = fitBounds(boundsOf(points, shown), w, h, 10)
  for (let i = 0; i < model.nodes.length; i++) {
    if (!shown[i]) continue
    const token = input.moduleTokens.get(model.moduleOf[i])
    ctx.fillStyle = token ? palette.tokens[token] : palette.foreground
    ctx.globalAlpha = 0.85
    ctx.beginPath()
    ctx.arc(
      points.x[i] * world.k + world.tx,
      points.y[i] * world.k + world.ty,
      Math.max(1.2, input.radii[i] * world.k),
      0,
      Math.PI * 2,
    )
    ctx.fill()
  }
  ctx.globalAlpha = 1
  const topLeft = screenToWorld(input.camera, 0, 0)
  const bottomRight = screenToWorld(input.camera, input.width, input.height)
  const view = insideCanvas(
    {
      x: topLeft.x * world.k + world.tx,
      y: topLeft.y * world.k + world.ty,
      w: (bottomRight.x - topLeft.x) * world.k,
      h: (bottomRight.y - topLeft.y) * world.k,
    },
    w,
    h,
  )
  if (view) {
    // what is off screen is veiled, and the view is a lit window with a fine edge
    ctx.fillStyle = withAlpha(palette.background, 0.45)
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.roundRect(view.x, view.y, view.w, view.h, 4)
    ctx.fill('evenodd')
    ctx.strokeStyle = palette.primary
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.roundRect(view.x, view.y, view.w, view.h, 4)
    ctx.stroke()
  }
  return world
}
