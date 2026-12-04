import type { RefObject } from 'react'

import type { Rect } from './fitView'
import type { Look } from './paint2d'
import type { Styles } from './style'
import type { View, ViewNode } from './view'

/** What the page asks of the drawing, the same in 2D and 3D. */
export type GraphHandle = {
  /**
   * Frames every node, or those `only` keeps, with their names, inside `free` (the part of the drawing nothing
   * covers); `close` allows a closer zoom, for a part and its neighbours
   */
  fit: (
    ms: number,
    free: Rect,
    only?: (node: ViewNode) => boolean,
    close?: boolean,
    /** The opening: fly in from far out to the fitted view, easing out, instead of a plain move */
    entrance?: boolean,
  ) => void
  /** Whether the layout has been drawn and has places to frame (the drawing may still be loading) */
  ready?: () => boolean
  zoomBy: (factor: number, ms: number) => void
  panBy: (dx: number, dy: number, ms: number) => void
  /** Stops drawing while nothing moves, and starts again */
  pause: () => void
  resume: () => void
  /** Lets every node go where the forces take it */
  unpinAll: () => void
  /** The part of the graph on screen, in graph units; null where it cannot be told (3D) */
  viewport: () => Rect | null
  /** Where a graph point is on the drawing, in CSS pixels from its top left; null where it cannot be told (3D) */
  toScreen: (x: number, y: number) => { x: number; y: number } | null
  /** Ends a flight of the camera in progress (the reader took over) */
  stop?: () => void
  /** Puts a graph point in the middle of the drawing */
  centerAt: (x: number, y: number, ms: number) => void
}

export type GraphProps = {
  data: View
  width: number
  height: number
  look: Look
  styles: Styles
  /** Light travels along the lit lines (motion allowed and the reader active) */
  particles: boolean
  /** Transitions animate; with reduced motion the camera jumps */
  motion: boolean
  /** Organic (the forces alone) or a mind map (rings around the root) */
  layout: 'organic' | 'mind'
  /** A dragged node stays where it is dropped */
  keepDropped: boolean
  onNodeClick: (node: ViewNode) => void
  onBackgroundClick: () => void
  onHover: (node: ViewNode | null) => void
  /** The layout has come to rest */
  onSettled: () => void
  /** The camera or the layout moved (for the minimap) */
  onViewChange?: () => void
  /** The layout took a step, so the camera can follow what it frames while it settles */
  onTick?: () => void
  /** A node was clicked twice: a group opens or closes, a part or the centre is zoomed to */
  onNodeDoubleClick?: (node: ViewNode) => void
  /** Empty space was clicked twice: the whole map is fitted */
  onBackgroundDoubleClick?: () => void
  /** A node was dropped; `pinned` says whether it stays there */
  onDrop: (node: ViewNode, pinned: boolean) => void
  graphRef: RefObject<GraphHandle | null>
}

/** Frames the layout runs before it is frozen: enough to settle, and then the map costs nothing. */
export const COOLDOWN_TICKS = 220
/** Frames run before the first one is shown, so the map opens nearly settled instead of exploding outward. */
export const WARMUP_TICKS = 80
/** Frames run before the opening is drawn, so it appears settled and nothing moves once it is shown. */
export const OPENING_TICKS = WARMUP_TICKS + COOLDOWN_TICKS
