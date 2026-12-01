import type React from 'react'
import { useEffect, useRef, useState } from 'react'

import { clampFrame, type PanelFrame } from './panelFrame'

/** How far one arrow key press resizes a panel, in CSS pixels. */
const STEP = 24

type Bounds = { width: number; height: number; left: number; top: number }

/** The map's size and place on the page, which a panel stays inside. */
function boundsOf(container: React.RefObject<HTMLElement | null>): Bounds {
  const rect = container.current?.getBoundingClientRect()
  return {
    width: rect?.width ?? 1280,
    height: rect?.height ?? 800,
    left: rect?.left ?? 0,
    top: rect?.top ?? 0,
  }
}

type Input = {
  initial: PanelFrame
  /** Whether the panel floats (a wide screen); a sheet is neither dragged nor resized */
  floating: boolean
  container: React.RefObject<HTMLElement | null>
  /** Which edge holds the resize handle */
  resizeFrom: 'left' | 'right'
}

/**
 * Where a floating panel sits and how wide it is, kept inside the map: dragged by its title bar, resized by its inner
 * edge by pointer or by the arrow keys on the handle, and kept in reach when the window shrinks.
 */
export function usePanelFrame({ initial, floating, container, resizeFrom }: Input) {
  const [frame, setFrame] = useState<PanelFrame>(initial)
  const drag = useRef<{ dx: number; dy: number } | null>(null)
  const size = useRef<{ startX: number; width: number; x: number } | null>(null)

  // A window made smaller keeps the panel in reach
  useEffect(() => {
    if (!floating) return
    const keep = () => setFrame((f) => clampFrame(f, boundsOf(container)))
    window.addEventListener('resize', keep)
    keep()
    return () => window.removeEventListener('resize', keep)
  }, [floating, container])

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!floating || (e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const b = boundsOf(container)
    drag.current = { dx: e.clientX - b.left - frame.x, dy: e.clientY - b.top - frame.y }
  }
  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!start) return
    const b = boundsOf(container)
    setFrame((f) =>
      clampFrame({ ...f, x: e.clientX - b.left - start.dx, y: e.clientY - b.top - start.dy }, b),
    )
  }
  const endDrag = () => (drag.current = null)

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    size.current = { startX: e.clientX, width: frame.width, x: frame.x }
  }
  const moveResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = size.current
    if (!start) return
    const delta = e.clientX - start.startX
    const b = boundsOf(container)
    setFrame(
      resizeFrom === 'right'
        ? clampFrame({ ...frame, width: start.width + delta }, b)
        : clampFrame({ ...frame, width: start.width - delta, x: start.x + delta }, b),
    )
  }
  const endResize = () => (size.current = null)
  const keyResize = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const toward = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (toward === 0) return
    e.preventDefault()
    const grow = (resizeFrom === 'right' ? 1 : -1) * toward
    const b = boundsOf(container)
    setFrame((f) =>
      clampFrame(
        { ...f, width: f.width + grow * STEP, x: resizeFrom === 'right' ? f.x : f.x - grow * STEP },
        b,
      ),
    )
  }

  return {
    frame,
    /** Spread on the title bar */
    bar: {
      onPointerDown: startDrag,
      onPointerMove: moveDrag,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
    /** Spread on the resize handle */
    grip: {
      onPointerDown: startResize,
      onPointerMove: moveResize,
      onPointerUp: endResize,
      onPointerCancel: endResize,
      onKeyDown: keyResize,
    },
  }
}
