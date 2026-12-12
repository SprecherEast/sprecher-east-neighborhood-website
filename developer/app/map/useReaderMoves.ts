import { useEffect, useRef, type RefObject } from 'react'

/** What a reader does to move the view: a wheel zooms, a finger pans or pinches, a pressed mouse drags. A tap is none. */
const MOVES = ['wheel', 'touchmove', 'pointermove'] as const

/**
 * Calls `onMove` whenever the reader pans or zooms the drawing, or drags a node in it; a tap or a click is not a
 * move, so the camera still frames after one. It listens in the capture phase, since the
 * graph library's zoom stops the wheel and touch events it handles from bubbling, so a listener on the way back up
 * (React's `onWheel`) never hears a wheel zoom.
 */
export function useReaderMoves(surface: RefObject<HTMLElement | null>, onMove: () => void) {
  const latest = useRef(onMove)
  latest.current = onMove
  useEffect(() => {
    const el = surface.current
    if (!el) return
    const heard = (e: Event) => {
      // a mouse only passing over the drawing moves nothing
      if (e.type === 'pointermove' && !(e as PointerEvent).buttons) return
      latest.current()
    }
    for (const name of MOVES) el.addEventListener(name, heard, { capture: true, passive: true })
    return () => {
      for (const name of MOVES) el.removeEventListener(name, heard, { capture: true })
    }
  }, [surface])
}
