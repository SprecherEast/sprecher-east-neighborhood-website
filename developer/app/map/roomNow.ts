import { freeRoom, type Rect } from './fitView'

/** The part of the drawing nothing floats over now: the bars, the legend, the breadcrumb (`data-map-overlay`). */
export function freeRoomNow(el: HTMLElement | null): Rect {
  if (!el) return { x: 0, y: 0, w: 0, h: 0 }
  const r = el.getBoundingClientRect()
  const overlays = [...document.querySelectorAll('[data-map-overlay]')].map((o) => {
    const b = o.getBoundingClientRect()
    return { x: b.left, y: b.top, w: b.width, h: b.height }
  })
  return freeRoom({ x: r.left, y: r.top, w: r.width, h: r.height }, overlays)
}
