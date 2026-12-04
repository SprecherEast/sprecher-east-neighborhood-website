import { useEffect, useRef, type RefObject } from 'react'
import type { ForceGraphMethods } from 'react-force-graph-2d'

import { Entrance, flyAt, FLY_MS, type Eye } from './entrance'
import type { ViewLink, ViewNode } from './view'

type Methods = ForceGraphMethods<ViewNode, ViewLink>

/** How far out the opening starts, as a share of the fitted zoom. */
const FAR_SHARE = 0.2

/**
 * What moves in the flat map besides the layout: the parts growing in (the opening ring by ring, an area opened
 * later from its parent; none with reduced motion) and the camera's fly-in.
 */
export function useStage2D(
  fg: RefObject<Methods | undefined>,
  nodes: () => ViewNode[],
  motion: boolean,
  minZoom: number,
) {
  const grown = useRef<{ motion: boolean; entrance: Entrance }>(null)
  if (grown.current?.motion !== motion) grown.current = { motion, entrance: new Entrance(motion) }
  const entrance = grown.current.entrance
  /** The layout has been drawn once: the first drawing settles before its first frame */
  const openedRef = useRef(false)
  /** The layout has come to rest at least once: until then nothing is drawn, so no part shows stacked or moving */
  const settledRef = useRef(false)
  const flight = useRef<number | null>(null)

  const stop = () => {
    if (flight.current !== null) window.cancelAnimationFrame(flight.current)
    flight.current = null
  }
  useEffect(() => stop, [])

  /** Flies the camera in from far out to `view`, easing out, and starts the parts growing ring by ring with it. */
  const flyIn = (view: Eye) => {
    const g = fg.current
    if (!g) return
    // reduced motion, even when found after the opening was asked for: the fitted view at once, no flight
    if (!motion) {
      g.centerAt(view.x, view.y, 0)
      g.zoom(view.k, 0)
      return
    }
    const from = { ...g.centerAt(), k: Math.max(minZoom, view.k * FAR_SHARE) }
    const start = performance.now()
    grown.current?.entrance.restart(nodes(), start)
    const step = (now: number) => {
      const eye = flyAt(from, view, now - start)
      g.centerAt(eye.x, eye.y, 0)
      g.zoom(eye.k, 0)
      flight.current = now - start < FLY_MS ? window.requestAnimationFrame(step) : null
    }
    g.centerAt(from.x, from.y, 0)
    g.zoom(from.k, 0)
    flight.current = window.requestAnimationFrame(step)
  }

  /** Called on each frame: notes the first one with places to draw, and the parts that are new. */
  const frame = (shown: readonly ViewNode[], now: number) => {
    if (!openedRef.current && settledRef.current && shown.some((n) => n.x !== undefined))
      openedRef.current = true
    entrance.observe(shown, now)
  }

  /** The layout came to rest: the settled places are in and the map can be drawn. */
  const markSettled = () => {
    settledRef.current = true
    if (nodes().some((n) => n.x !== undefined)) openedRef.current = true
  }

  return {
    entrance,
    opened: () => openedRef.current,
    settled: () => settledRef.current,
    markSettled,
    frame,
    flyIn,
    stop,
  }
}
