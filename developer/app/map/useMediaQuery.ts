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

/** The tablet width and up (the theme's `md` breakpoint), where the panels float and can be dragged. */
export const DESKTOP_QUERY = '(min-width: 48rem)'
/** Wide enough (the theme's `lg` breakpoint) for the controls and the details to be open side by side. */
export const WIDE_QUERY = '(min-width: 64rem)'
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
