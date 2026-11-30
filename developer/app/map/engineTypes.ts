import type { MapModel, ModelEdge } from './model'
import type { Palette } from './palette'
import type { Route } from './path'
import type { Styles } from './style'

export type LayoutMode = 'free' | 'mind'

/** What the React side tells the engine; each is replaced, never changed in place, so a changed reference is a change. */
export type EngineInputs = {
  model: MapModel
  styles: Styles
  palette: Palette
  layout: LayoutMode
  hiddenModules: ReadonlySet<string>
  collapsed: ReadonlySet<number>
  selected: number
  route: Route | null
  matches: ReadonlySet<number>
  gapNodes: ReadonlySet<number>
  /** Each node's radius in world units: a folded group is larger the more it holds */
  radii: Float64Array
  /** How many parts sit inside each node, for the count on a folded group */
  descendants: Int32Array
  /** The lines on screen, with relationships into folded groups carried up to them (`liftEdges`) */
  edges: readonly ModelEdge[]
  /** False when the reader asked for reduced motion */
  motion: boolean
  /** A dragged part stays where it is dropped (pinned); otherwise it springs back home */
  keepDropped: boolean
}

export type EngineEvents = {
  onSelect(node: number): void
  /** Pointer over a node (-1 for none), with the pointer's place in the page for a tooltip */
  onHover(node: number, clientX: number, clientY: number): void
  onToggleCollapse(node: number): void
  onPinnedChange(pinned: ReadonlySet<number>): void
  /** The first layout has settled: the loading message can go */
  onReady(): void
}
