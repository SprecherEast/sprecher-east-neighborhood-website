/** The view: a screen point is the world point times `k`, moved by `tx`, `ty` (CSS pixels). */
export type Camera = { tx: number; ty: number; k: number }
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number }
export type Point = { x: number; y: number }

export const MIN_ZOOM = 0.04
export const MAX_ZOOM = 6

const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k))

export const worldToScreen = (cam: Camera, x: number, y: number): Point => ({
  x: x * cam.k + cam.tx,
  y: y * cam.k + cam.ty,
})

export const screenToWorld = (cam: Camera, x: number, y: number): Point => ({
  x: (x - cam.tx) / cam.k,
  y: (y - cam.ty) / cam.k,
})

/** Zooms by `factor` keeping the world point under the screen point (`sx`, `sy`) where it is. */
export function zoomAt(cam: Camera, sx: number, sy: number, factor: number): Camera {
  const k = clampZoom(cam.k * factor)
  const ratio = k / cam.k
  return { k, tx: sx - (sx - cam.tx) * ratio, ty: sy - (sy - cam.ty) * ratio }
}

/** The camera that shows `bounds` centred in a `width` x `height` view with `padding` around it. */
export function fitBounds(bounds: Bounds, width: number, height: number, padding: number): Camera {
  const w = Math.max(bounds.maxX - bounds.minX, 1)
  const h = Math.max(bounds.maxY - bounds.minY, 1)
  const k = clampZoom(Math.min((width - padding * 2) / w, (height - padding * 2) / h))
  const cx = (bounds.minX + bounds.maxX) / 2
  const cy = (bounds.minY + bounds.maxY) / 2
  return { k, tx: width / 2 - cx * k, ty: height / 2 - cy * k }
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const gap = (a: Point, b: Point) => Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1)

/**
 * The camera after two fingers move from `start` to `end`: the world point under their middle follows
 * the middle, and the zoom follows how far apart they are. Always computed from the camera the gesture
 * began with, so lifting one finger and putting it back never makes the view jump.
 */
export function pinchCamera(
  began: Camera,
  start: readonly [Point, Point],
  end: readonly [Point, Point],
): Camera {
  const from = middle(start[0], start[1])
  const to = middle(end[0], end[1])
  const k = clampZoom((began.k * gap(end[0], end[1])) / gap(start[0], start[1]))
  const world = screenToWorld(began, from.x, from.y)
  return { k, tx: to.x - world.x * k, ty: to.y - world.y * k }
}

/** A point `t` (0 to 1) of the way from one camera to another; zoom moves by ratio so it feels even. */
export function lerpCamera(a: Camera, b: Camera, t: number): Camera {
  if (t >= 1) return { ...b }
  return {
    tx: a.tx + (b.tx - a.tx) * t,
    ty: a.ty + (b.ty - a.ty) * t,
    k: a.k * Math.pow(b.k / a.k, t),
  }
}

/** The space panels cover along each edge of the view, in pixels. */
export type Insets = { left: number; right: number; top: number; bottom: number }

/** Like `fitBounds`, but centred in what is left of the view once the panels' space is taken away. */
export function fitBoundsInside(
  bounds: Bounds,
  width: number,
  height: number,
  insets: Insets,
  padding: number,
): Camera {
  const inner = fitBounds(
    bounds,
    Math.max(width - insets.left - insets.right, 1),
    Math.max(height - insets.top - insets.bottom, 1),
    padding,
  )
  return { ...inner, tx: inner.tx + insets.left, ty: inner.ty + insets.top }
}

/** The most margin round the whole map, in pixels */
const MAX_FIT_PADDING = 70

/** The margin round the whole map: roomy on a big screen, but never more than a twelfth of the free area, so a phone is used. */
export function fitPadding(width: number, height: number, insets: Insets): number {
  const free = Math.min(width - insets.left - insets.right, height - insets.top - insets.bottom)
  return Math.max(8, Math.min(MAX_FIT_PADDING, Math.round(free / 12)))
}

const MAX_FRAMING_ZOOM = 1.3

/**
 * A close view of a few nodes: framed in the space the panels leave free, and never zoomed in further than reads
 * comfortably (a single node gets a wider margin than several, and a small free space a smaller one).
 */
export function framingCamera(
  bounds: Bounds,
  width: number,
  height: number,
  insets: Insets,
  several: boolean,
): Camera {
  // the margin is in proportion to the free space, so a small one (a phone above its details sheet) still frames close
  const free = Math.min(width - insets.left - insets.right, height - insets.top - insets.bottom)
  const margin = Math.min(several ? 98 : 140, Math.round(free / 6))
  const framed = fitBoundsInside(bounds, width, height, insets, margin)
  const k = Math.min(framed.k, MAX_FRAMING_ZOOM)
  if (k === framed.k) return framed
  const cx = (bounds.minX + bounds.maxX) / 2
  const cy = (bounds.minY + bounds.maxY) / 2
  const freeX = insets.left + (width - insets.left - insets.right) / 2
  const freeY = insets.top + (height - insets.top - insets.bottom) / 2
  return { k, tx: freeX - cx * k, ty: freeY - cy * k }
}
