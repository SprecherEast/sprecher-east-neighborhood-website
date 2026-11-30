import type { Point } from './camera'
import type { Points } from './arrange'
import type { EngineInputs } from './engine'
import { moveWithParts, snapToTarget, tug } from './settle'

/** What a drag needs from the engine: its current state, read fresh each time, and two of its actions. */
export type DragHost = {
  inputs: () => EngineInputs
  shown: () => readonly boolean[]
  display: () => Points
  target: () => Points
  /** The engine's own set: a part held by a drag is in it, so the layout leaves it where the pointer is */
  pinned: () => Set<number>
  pin: (node: number) => void
  redraw: () => void
}

/**
 * Dragging a part: it follows the pointer with everything inside it and tugs on what it links to, so the links
 * stretch; when let go it springs back home with all it pulled, or stays pinned where it was dropped.
 */
export class NodeDrag {
  /** Where each part being dragged began, and whether it was pinned then */
  private started = new Map<number, { x: number; y: number; wasPinned: boolean }>()

  constructor(private host: DragHost) {}

  move(node: number, world: Point) {
    const { model, edges } = this.host.inputs()
    const display = this.host.display()
    const target = this.host.target()
    if (!this.started.has(node)) {
      this.started.set(node, {
        x: target.x[node],
        y: target.y[node],
        wasPinned: this.host.pinned().has(node),
      })
      this.host.pinned().add(node) // held, without telling the page: it is not a pin yet
    }
    const dx = world.x - display.x[node]
    const dy = world.y - display.y[node]
    tug(model, this.host.shown(), edges, display, node, dx, dy)
    moveWithParts(model, this.host.shown(), [target], node, dx, dy)
    this.host.redraw()
  }

  drop(node: number) {
    const start = this.started.get(node)
    this.started.delete(node)
    if (!start) return
    const inputs = this.host.inputs()
    this.host.pinned().delete(node)
    if (inputs.keepDropped || start.wasPinned) {
      this.host.pin(node)
      return
    }
    const target = this.host.target()
    const dx = start.x - target.x[node]
    const dy = start.y - target.y[node]
    moveWithParts(inputs.model, this.host.shown(), [target], node, dx, dy)
    if (!inputs.motion) snapToTarget(this.host.display(), target, this.host.shown())
    this.host.redraw()
  }
}
