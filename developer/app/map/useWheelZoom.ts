import { useEffect, type RefObject } from 'react'

import type { GraphHandle } from './graphTypes'

/** The zoom range of a wheel or a pinch. */
export const WHEEL_ZOOM = { min: 0.06, max: 5 } as const

/** What one wheel step multiplies the zoom by: `exp(-deltaY * 0.0014)`. */
export const wheelFactor = (deltaY: number) => Math.exp(-deltaY * 0.0014)

/**
 * A wheel zooms the flat map by `wheelFactor`, around the pointer, kept within `WHEEL_ZOOM`. It listens before the
 * graph library's own zoom, which it keeps from also zooming, and where the drawing has no `zoomAt` (3D) leaves the
 * wheel to the library.
 */
export function useWheelZoom(
  surface: RefObject<HTMLElement | null>,
  graph: RefObject<GraphHandle | null>,
) {
  useEffect(() => {
    const el = surface.current
    if (!el) return
    const heard = (e: WheelEvent) => {
      const g = graph.current
      if (!g?.zoomAt) return
      e.preventDefault()
      e.stopPropagation()
      const box = el.getBoundingClientRect()
      g.zoomAt(wheelFactor(e.deltaY), e.clientX - box.left, e.clientY - box.top)
    }
    el.addEventListener('wheel', heard, { capture: true, passive: false })
    return () => el.removeEventListener('wheel', heard, { capture: true })
  }, [surface, graph])
}
