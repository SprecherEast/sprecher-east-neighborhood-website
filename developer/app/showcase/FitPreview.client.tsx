'use client'

import React, { useLayoutEffect, useRef } from 'react'

/**
 * Centers a preview in its box and shows one that is taller than the box, a whole page say, smaller, so that all of it
 * is in view. A button, a badge or a row of them sits in the middle, wrapped or not; a block fills the width.
 */
export function FitPreview({ children }: { children: React.ReactNode }) {
  const content = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const drawn = content.current
    const box = drawn?.parentElement
    if (!drawn || !box) return
    // What is drawn may arrive later (a client example), so it is measured whenever it changes size, until it has
    // been made to fit once: the smaller size would be measured as a change too
    const observer = new ResizeObserver(() => {
      const { paddingTop, paddingBottom } = getComputedStyle(box)
      const room = box.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)
      if (drawn.offsetHeight <= room) return
      drawn.style.zoom = String(room / drawn.offsetHeight)
      observer.disconnect()
    })
    observer.observe(drawn)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={content} className="w-full min-w-0 text-center *:justify-center *:text-left">
      {children}
    </div>
  )
}
