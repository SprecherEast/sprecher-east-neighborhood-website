'use client'

import React, { useLayoutEffect, useRef } from 'react'

import { drawnEdges } from './drawnEdges'

/** A difference this small, in pixels, is rounding. */
const ROUNDING = 1

/**
 * Centers a preview in its box and shows one that is taller than the box, a whole page say, smaller, so that all of it
 * is in view. The example is drawn as it is anywhere else: only this component's own two elements are moved and
 * zoomed, by what the example is measured to draw, and no style reaches the example's elements (centering them with a
 * class pushed a switch's thumb out of its track).
 */
export function FitPreview({ children }: { children: React.ReactNode }) {
  const moved = useRef<HTMLDivElement>(null)
  const zoomed = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const mover = moved.current
    const zoomer = zoomed.current
    const box = mover?.parentElement
    if (!mover || !zoomer || !box) return

    // Measured whenever the box or what is drawn changes size (a client example arrives later), each time from scratch
    const fit = () => {
      mover.style.translate = ''
      zoomer.style.zoom = ''
      const { paddingTop, paddingBottom } = getComputedStyle(box)
      const room = box.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)
      if (zoomer.offsetHeight > room) zoomer.style.zoom = String(room / zoomer.offsetHeight)

      const drawn = drawnEdges(zoomer)
      if (!drawn) return
      const { left, right } = mover.getBoundingClientRect()
      const shift = (left + right - drawn.left - drawn.right) / 2
      if (Math.abs(shift) >= ROUNDING) mover.style.translate = `${shift}px`
    }
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    observer.observe(zoomer)
    // What replaces the waiting block may be exactly as tall as it, and then no size changes
    const swapped = new MutationObserver(fit)
    swapped.observe(zoomer, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      swapped.disconnect()
    }
  }, [])

  return (
    <div ref={moved} className="w-full min-w-0">
      <div ref={zoomed}>{children}</div>
    </div>
  )
}
