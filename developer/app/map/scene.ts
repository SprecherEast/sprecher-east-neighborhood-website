import type { Camera } from './camera'
import type { Points } from './arrange'
import type { MapModel } from './model'
import type { Palette } from './palette'
import type { Route } from './path'
import type { NodeStyle, Styles } from './style'

/** Everything one frame needs. The renderer never changes it. */
export type Scene = {
  model: MapModel
  shown: readonly boolean[]
  points: Points
  camera: Camera
  width: number
  height: number
  palette: Palette
  styles: Styles
  layersOn: ReadonlySet<string>
  selected: number
  hovered: number
  /** The selected node and what it connects to; everything else is dimmed while it is set */
  focus: ReadonlySet<number> | null
  route: Route | null
  pinned: ReadonlySet<number>
  collapsed: ReadonlySet<number>
  matches: ReadonlySet<number>
  gapNodes: ReadonlySet<number>
  /** Seconds, for the things that move */
  time: number
  /** False when the reader asked for reduced motion: nothing breathes, travels or grows in */
  motion: boolean
  /** When each node appeared (seconds), for the grow-in; absent means long ago */
  born: ReadonlyMap<number, number>
}

export const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

/** Nodes grow a little as the view zooms in, and never shrink past what can still be seen or tapped. */
export const nodeScale = (zoom: number) => Math.min(1.6, Math.max(0.55, Math.pow(zoom, 0.35)))

/** A node's radius on the screen, in pixels, at this zoom. */
export const screenRadius = (style: NodeStyle, zoom: number) =>
  Math.max(style.radius * zoom * nodeScale(zoom), 2.5)
