import type React from 'react'

import { freeRoom, type Rect } from './fitView'
import { PHONE_PX } from './useMediaQuery'

/**
 * How wide the drawing fades out at its left and right sides, in CSS pixels, so a glow ends softly beside a panel:
 * `map.css` reads it as `--map-side-fade`, set on the drawing (`MapView.client.tsx`), and the free room keeps clear
 * of it so no name fades out. On a phone (a page under `PHONE_PX`) the drawing meets the screen's edges, not a
 * panel, so it does not fade; on a wider page it fades however narrow the panels leave it.
 */
export const sideFadePx = (pageWidth: number) => (pageWidth < PHONE_PX ? 0 : 28)

/** `room` (in a drawing `width` wide, on a page `pageWidth` wide) less the strips at the drawing's sides where it fades out. */
export function clearOfFade(room: Rect, width: number, pageWidth = width): Rect {
  const fade = sideFadePx(pageWidth)
  const x0 = Math.max(room.x, fade)
  const x1 = Math.min(room.x + room.w, width - fade)
  return { ...room, x: x0, w: Math.max(0, x1 - x0) }
}

/** The page the drawing `el` is on (the map's root), if it is drawn yet. */
export const pageOf = (el: HTMLElement | null) => el?.closest<HTMLElement>('.map-root') ?? null

/** The width of the page the drawing `el` is on, or `fallback` before it is drawn. */
export const pageWidthOf = (el: HTMLElement | null, fallback: number) =>
  pageOf(el)?.clientWidth ?? fallback

/**
 * The drawing's side fade for `map.css` (`--map-side-fade`), judged by the width of the page it is on, as measured
 * (`MapView.client.tsx` keeps it in state from its resize observer, so the fade follows the page on every render).
 */
export const sideFadeStyle = (pageWidth: number) =>
  ({ '--map-side-fade': `${sideFadePx(pageWidth)}px` }) as React.CSSProperties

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
  return clearOfFade(
    freeRoom({ x: r.left, y: r.top, w: r.width, h: r.height }, overlays),
    r.width,
    pageWidthOf(el, window.innerWidth),
  )
}
