import type { Camera } from './camera'
import type { Points } from './arrange'
import type { Palette } from './palette'
import type { Route } from './path'
import type { MapModel as Model, ModelEdge } from './model'
import type { Styles, StyleToken } from './style'

/** Everything one frame needs. The renderer never changes it. */
export type Scene = {
  model: Model
  shown: readonly boolean[]
  points: Points
  camera: Camera
  width: number
  height: number
  palette: Palette
  styles: Styles
  /** The lines on screen (relationships into folded groups carried up to them) */
  edges: readonly ModelEdge[]
  /** Each node's radius in world units */
  radii: Float64Array
  /** How many parts sit inside each node */
  descendants: Int32Array
  /** The colour of each module's territory */
  moduleTokens: ReadonlyMap<string, StyleToken>
  selected: number
  hovered: number
  /** The node in focus (the selected one, else the hovered one), or -1 */
  focusNode: number
  /** The focus node and what it connects to; everything else is dimmed while it is set */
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

/**
 * A node's radius on the screen, in pixels, at this zoom, from its radius in world units: it follows the zoom up to
 * full size, then grows more slowly than the spacing, and never shrinks past what can still be seen or tapped.
 */
export const screenRadius = (radius: number, zoom: number) =>
  Math.max(radius * (zoom <= 1 ? zoom : Math.pow(zoom, 0.6)), 3)

/**
 * Where a folded group's count badge sits on its ring (upper right), as a box in screen pixels; null when the node
 * has none (not folded, nothing inside, or too small to carry one). Drawing and label placement both use it.
 */
export function countBadge(scene: Scene, node: number, x: number, y: number, r: number) {
  const count = scene.descendants[node]
  if (!scene.collapsed.has(node) || count <= 0 || r < 16) return null
  const w = Math.max(16, String(count).length * 6.2 + 9)
  const cx = x + r * 0.707
  const cy = y - r * 0.707
  return { x: cx - w / 2, y: cy - 8, w, h: 16, text: String(count) }
}
