import { useSyncExternalStore } from 'react'

/** Whether a media query matches, kept up to date; `fallback` is what the server and the first render assume. */
export function useMediaQuery(query: string, fallback = false): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
    () => fallback,
  )
}

/**
 * The map's one phone threshold, in CSS pixels: the theme's `md` breakpoint (48rem). Narrower is a phone (the
 * smaller overview, the controls and details as sheets); from it up the panels float and can be dragged.
 */
export const PHONE_PX = 768
/** The tablet width and up (`PHONE_PX`, the theme's `md` breakpoint), where the panels float and can be dragged. */
export const DESKTOP_QUERY = `(min-width: ${PHONE_PX / 16}rem)`
/**
 * Wide enough for the open details to keep room of their own beside the drawing; narrower, they float over it. The
 * map's own width, a little over the theme's `lg` (`WIDE_QUERY` in the UI kit's `layoutSizes.ts`).
 */
export const DETAILS_QUERY = '(min-width: 64rem)'
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
