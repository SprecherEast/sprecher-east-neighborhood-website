import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

import type { GraphHandle } from './graphTypes'

/** How long light keeps travelling after the reader last did something. */
export const ACTIVE_MS = 8000
/** How long after the layout settles, with nothing moving, drawing stops altogether. */
const PAUSE_AFTER_MS = 1500

/**
 * Keeps an idle map free: light travels only while the reader is active, and once the layout has settled and no
 * light travels, drawing stops until the next touch, click, wheel or key. `wake` is called for anything the page
 * itself changes (a selection, a cluster opened).
 */
export function useIdle(
  graph: RefObject<GraphHandle | null>,
  surface: RefObject<HTMLElement | null>,
  motion: boolean,
) {
  const [active, setActive] = useState(true)
  const settled = useRef(false)
  const timers = useRef<{ active?: number; pause?: number }>({})

  const schedulePause = useCallback(() => {
    window.clearTimeout(timers.current.pause)
    timers.current.pause = window.setTimeout(() => {
      if (settled.current) graph.current?.pause()
    }, PAUSE_AFTER_MS)
  }, [graph])

  const wake = useCallback(() => {
    graph.current?.resume()
    setActive(true)
    window.clearTimeout(timers.current.active)
    timers.current.active = window.setTimeout(() => {
      setActive(false)
      schedulePause()
    }, ACTIVE_MS)
    window.clearTimeout(timers.current.pause)
  }, [graph, schedulePause])

  const onSettled = useCallback(() => {
    settled.current = true
    if (!active || !motion) schedulePause()
  }, [active, motion, schedulePause])

  const onMoving = useCallback(() => {
    settled.current = false
  }, [])

  useEffect(() => {
    const el = surface.current
    if (!el) return
    const events = ['pointerdown', 'pointermove', 'wheel', 'touchstart', 'keydown'] as const
    // in the capture phase, so drawing has restarted before the graph library handles the event
    for (const name of events) el.addEventListener(name, wake, { capture: true, passive: true })
    return () => {
      for (const name of events) el.removeEventListener(name, wake, { capture: true })
    }
  }, [surface, wake])

  useEffect(() => {
    const t = timers.current
    return () => {
      window.clearTimeout(t.active)
      window.clearTimeout(t.pause)
    }
  }, [])

  return { particles: motion && active, wake, onSettled, onMoving }
}
