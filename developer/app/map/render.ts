import type { Camera } from './camera'
import type { Points } from './arrange'
import { drawScene } from './draw'
import type { EngineInputs } from './engine'
import { linkedTo, territoriesOf } from './overview'
import { drawMinimap } from './minimap'
import type { Scene } from './scene'

/** What one frame is drawn from: the engine's state at that moment. */
export type FrameState = {
  inputs: EngineInputs
  shown: readonly boolean[]
  display: Points
  camera: Camera
  width: number
  height: number
  hovered: number
  pinned: ReadonlySet<number>
  born: ReadonlyMap<number, number>
  time: number
  dpr: number
}

/** Draws the map and, when there is one, the overview. Returns the overview's camera, for jumping around. */
export function renderFrame(
  ctx: CanvasRenderingContext2D,
  overview: HTMLCanvasElement | null,
  state: FrameState,
): Camera | null {
  const { inputs } = state
  // the focus is the selected part, or else the one under the pointer: its links light up either way
  const focusNode = inputs.selected >= 0 ? inputs.selected : state.hovered
  const scene: Scene = {
    model: inputs.model,
    shown: state.shown,
    points: state.display,
    camera: state.camera,
    width: state.width,
    height: state.height,
    palette: inputs.palette,
    styles: inputs.styles,
    edges: inputs.edges,
    radii: inputs.radii,
    descendants: inputs.descendants,
    moduleTokens: territoriesOf(inputs.model),
    selected: inputs.selected,
    hovered: state.hovered,
    focusNode,
    focus: focusNode >= 0 ? new Set([focusNode, ...linkedTo(inputs.edges, focusNode)]) : null,
    route: inputs.route,
    pinned: state.pinned,
    collapsed: inputs.collapsed,
    matches: inputs.matches,
    gapNodes: inputs.gapNodes,
    time: state.time,
    motion: inputs.motion,
    born: state.born,
  }
  drawScene(ctx, scene)
  if (!overview) return null
  return drawMinimap(overview, {
    model: inputs.model,
    shown: state.shown,
    points: state.display,
    camera: state.camera,
    width: state.width,
    height: state.height,
    palette: inputs.palette,
    radii: inputs.radii,
    moduleTokens: territoriesOf(inputs.model),
    dpr: state.dpr,
  })
}
