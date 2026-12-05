import { useEffect, useState, type RefObject } from 'react'

import { pageOf, pageWidthOf } from './roomNow'

/** The drawing's size in CSS pixels, and the width of the page it is on, which decides its side fade (`roomNow.ts`). */
export type DrawingSize = { width: number; height: number; page: number }

/**
 * The size of the drawing `box` and the width of its page, kept in state from one resize observer watching both,
 * so a render reads them from state, never from the page. The page can change width while the drawing keeps its
 * own (a panel taking or giving back its side). All 0 until the drawing is measured.
 */
export function useDrawingSize(box: RefObject<HTMLElement | null>): DrawingSize {
  const [size, setSize] = useState<DrawingSize>({ width: 0, height: 0, page: 0 })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const rect = el.getBoundingClientRect()
      const [width, height] = [Math.round(rect.width), Math.round(rect.height)]
      const page = pageWidthOf(el, width)
      setSize((was) =>
        was.width === width && was.height === height && was.page === page
          ? was
          : { width, height, page },
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    const page = pageOf(el)
    if (page) observer.observe(page)
    measure()
    return () => observer.disconnect()
  }, [box])
  return size
}
