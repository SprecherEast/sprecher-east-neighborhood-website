import type { RefObject } from 'react'

import type { Look } from './paint2d'
import type { Styles } from './style'
import type { View, ViewNode } from './view'

/** What the page asks of the drawing, the same in 2D and 3D. */
export type GraphHandle = {
  /** Brings the node to the middle and close, with its neighbours around it */
  focusOn: (node: ViewNode, ms: number) => void
  /** Frames every node, or those `only` keeps */
  fit: (ms: number, only?: (node: ViewNode) => boolean) => void
  zoomBy: (factor: number, ms: number) => void
  panBy: (dx: number, dy: number, ms: number) => void
  /** Stops drawing while nothing moves, and starts again */
  pause: () => void
  resume: () => void
  /** Lets every node go where the forces take it */
  unpinAll: () => void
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
  /** A dragged node stays where it is dropped */
  keepDropped: boolean
  onNodeClick: (node: ViewNode) => void
  onBackgroundClick: () => void
  onHover: (node: ViewNode | null) => void
  /** The layout has come to rest */
  onSettled: () => void
  /** A node was dropped; `pinned` says whether it stays there */
  onDrop: (node: ViewNode, pinned: boolean) => void
  graphRef: RefObject<GraphHandle | null>
}

/** Frames the layout runs before it is frozen: enough to settle, and then the map costs nothing. */
export const COOLDOWN_TICKS = 220
/** Frames run before the first one is shown, so the map opens nearly settled instead of exploding outward. */
export const WARMUP_TICKS = 80
