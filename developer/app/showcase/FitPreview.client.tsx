'use client'

import React, { useLayoutEffect, useRef } from 'react'

import { drawnEdges } from './drawnEdges'

/** A difference this small, in pixels, is rounding. */
const ROUNDING = 1

type Size = { width: number; height: number }

/** How wide what is drawn runs and how tall it stands, on the screen. */
const drawnSize = (example: HTMLElement): Size => {
  const edges = drawnEdges(example)
  return {
    width: edges ? edges.right - edges.left : 0,
    height: example.getBoundingClientRect().height,
  }
}

const fits = (drawn: Size, room: Size) =>
  drawn.width <= room.width + ROUNDING && drawn.height <= room.height + ROUNDING

/** Draws an example that is larger than its room smaller, so that all of it is in view. */
function shrink(example: HTMLElement, room: Size) {
  example.style.zoom = ''
  example.style.width = ''
  const size = drawnSize(example)
  if (fits(size, room)) return
  const smaller = (drawn: Size) => Math.min(room.width / drawn.width, room.height / drawn.height, 1)

  // Zoomed out, it has more width to lay itself out in, as on a larger screen
  example.style.zoom = String(smaller(size))
  if (fits(drawnSize(example), room)) return

  // One that grows with its width, such as a picture, would never fit so: its width is kept
  example.style.zoom = ''
  example.style.width = `${Math.max(size.width, room.width)}px`
  example.style.zoom = String(smaller(drawnSize(example)))
}

/**
 * Centers a preview in its box and shows one that is larger than the box, a whole page or a wide table say, smaller, so
 * that all of it is in view. The example is drawn as it is anywhere else: only this component's own two elements are
 * moved and zoomed, by what the example is measured to draw, and no style reaches the example's elements (centering
 * them with a class pushed a switch's thumb out of its track).
 */
export function FitPreview({ children }: { children: React.ReactNode }) {
  const moved = useRef<HTMLDivElement>(null)
  const zoomed = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const mover = moved.current
    const zoomer = zoomed.current
    const box = mover?.parentElement
    if (!mover || !zoomer || !box) return

    // Each time from scratch, so nothing adds up
    const fit = () => {
      mover.style.translate = ''
      const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(box)
      shrink(zoomer, {
        width: box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight),
        height: box.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom),
      })
      const drawn = drawnEdges(zoomer)
      if (!drawn) return
      const { left, right } = mover.getBoundingClientRect()
      const shift = (left + right - drawn.left - drawn.right) / 2
      if (Math.abs(shift) >= ROUNDING) mover.style.translate = `${shift}px`
    }
    const resized = new ResizeObserver(fit)
    resized.observe(box)
    resized.observe(zoomer)
    // What replaces the waiting block may be exactly as tall as it, and then no size changes
    const swapped = new MutationObserver(fit)
    swapped.observe(zoomer, { childList: true, subtree: true })
    // A font that arrives late changes how wide the words are, and no box's size
    document.fonts?.addEventListener('loadingdone', fit)
    return () => {
      resized.disconnect()
      swapped.disconnect()
      document.fonts?.removeEventListener('loadingdone', fit)
    }
  }, [])

  return (
    <div ref={moved} className="w-full min-w-0">
      <div ref={zoomed} data-zoomed>
        {children}
      </div>
    </div>
  )
}
