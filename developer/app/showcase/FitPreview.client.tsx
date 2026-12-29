'use client'

import React, { useLayoutEffect, useRef } from 'react'

import { drawnEdges } from './drawnEdges'

/** A difference this small, in pixels, is rounding. */
const ROUNDING = 1

/** The width and height inside a box's padding. */
function roomIn(box: HTMLElement) {
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(box)
  return {
    width: box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight),
    height: box.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom),
  }
}

/**
 * Centers a preview in its box and shows one that is larger than the box, a whole page or a wide table say, smaller, so
 * that all of it is in view. The example is drawn as it is anywhere else: only this component's own element is moved and
 * scaled, by what the example is measured to draw, and no style reaches the example's elements (centering them with a
 * class pushed a switch's thumb out of its track).
 *
 * It uses `scale`, which changes the drawing and not the layout. `zoom` gives the example more width to lay itself out
 * in: one with a container query then changed its layout and its height, was measured again, and so on without end.
 * It has no transition either: for a reader who asked for less motion the theme gives every element a very short one, and
 * a size read while it runs is the old one.
 */
export function FitPreview({ children }: { children: React.ReactNode }) {
  const fitted = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const example = fitted.current
    const box = example?.parentElement
    if (!example || !box) return
    let widened = false

    const fit = () => {
      example.style.translate = ''
      example.style.scale = ''
      const room = roomIn(box)
      let drawn = drawnEdges(example)
      if (!widened && drawn && drawn.right - drawn.left > room.width + ROUNDING) {
        // A box that scrolls would still cut a wide table: it gets the width the table needs. Once, so nothing repeats
        widened = true
        example.style.width = `${drawn.right - drawn.left}px`
        drawn = drawnEdges(example)
      }
      const width = drawn ? drawn.right - drawn.left : 0
      const { height } = example.getBoundingClientRect()
      const scale = Math.min(room.width / width, room.height / height, 1)
      if (scale < 1) example.style.scale = String(scale)

      const seen = drawnEdges(example)
      if (!seen) return
      const { left } = box.getBoundingClientRect()
      const middle = left + parseFloat(getComputedStyle(box).paddingLeft) + room.width / 2
      const shift = middle - (seen.left + seen.right) / 2
      if (Math.abs(shift) >= ROUNDING) example.style.translate = `${shift}px`
    }
    const startOver = () => {
      widened = false
      example.style.width = ''
      fit()
    }

    const boxResized = new ResizeObserver(startOver)
    boxResized.observe(box)
    const exampleResized = new ResizeObserver(fit)
    exampleResized.observe(example)
    // What replaces the waiting block may be exactly as tall as it, and then no size changes
    const swapped = new MutationObserver(startOver)
    swapped.observe(example, { childList: true, subtree: true })
    // A font that arrives late changes how wide the words are, and no box's size
    document.fonts?.addEventListener('loadingdone', startOver)
    return () => {
      boxResized.disconnect()
      exampleResized.disconnect()
      swapped.disconnect()
      document.fonts?.removeEventListener('loadingdone', startOver)
    }
  }, [])

  return (
    <div ref={fitted} data-fitted className="w-full shrink-0 transition-none">
      {children}
    </div>
  )
}
