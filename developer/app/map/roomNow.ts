import { freeRoom, type Rect } from './fitView'
import { PHONE_PX } from './useMediaQuery'

/**
 * How wide the drawing fades out at its left and right sides, in CSS pixels, so a glow ends softly beside a panel:
 * `map.css` reads it as `--map-side-fade`, set on the drawing (`MapView.client.tsx`), and the free room keeps clear
 * of it so no name fades out. A phone's drawing meets the screen's edges, not a panel, so it does not fade.
 */
export const sideFadePx = (width: number) => (width < PHONE_PX ? 0 : 28)

/** `room` (in a drawing `width` wide) less the strips at the drawing's sides where it fades out. */
export function clearOfFade(room: Rect, width: number): Rect {
  const fade = sideFadePx(width)
  const x0 = Math.max(room.x, fade)
  const x1 = Math.min(room.x + room.w, width - fade)
  return { ...room, x: x0, w: Math.max(0, x1 - x0) }
}

/**
 * The part of the drawing nothing floats over now (the bars, the legend, the breadcrumb: `data-map-overlay`), clear
 * of the faded sides.
 */
export function freeRoomNow(el: HTMLElement | null): Rect {
  if (!el) return { x: 0, y: 0, w: 0, h: 0 }
  const r = el.getBoundingClientRect()
  const overlays = [...document.querySelectorAll('[data-map-overlay]')].map((o) => {
    const b = o.getBoundingClientRect()
    return { x: b.left, y: b.top, w: b.width, h: b.height }
  })
  return clearOfFade(freeRoom({ x: r.left, y: r.top, w: r.width, h: r.height }, overlays), r.width)
}
