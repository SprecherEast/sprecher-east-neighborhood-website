import { pinchCamera, screenToWorld, type Camera, type Point } from './camera'

const TAP_SLOP = 5
const DOUBLE_TAP_MS = 350
const TOUCH_SLOP = 14
const MOUSE_SLOP = 4

/** What the pointer handling needs from the engine. */
export type PointerHost = {
  canvas: HTMLCanvasElement
  camera(): Camera
  setCamera(camera: Camera): void
  /** The reader moved the view: any movement of the camera's own ends */
  userMoved(): void
  nodeAt(x: number, y: number, slop: number): number
  dragNode(node: number, world: Point): void
  /** The drag of a node has ended where it is now */
  drop(node: number): void
  unpin(node: number): void
  zoomBy(factor: number, at: Point): void
  hover(node: number, clientX: number, clientY: number): void
  select(node: number): void
  toggleCollapse(node: number): void
}

type Gesture =
  | { kind: 'pan'; start: Point; camera: Camera; moved: boolean }
  | { kind: 'node'; node: number; start: Point; moved: boolean }
  | { kind: 'pinch'; began: Camera; start: [Point, Point] }

/**
 * The map's pointer input: drag to pan, drag a node to pull it and its links, tap to select, double-tap to fold, wheel to
 * zoom toward the pointer, two fingers to pinch, right-click to unpin. Mouse, touch and pen go through one path.
 */
export class PointerInput {
  private pointers = new Map<number, Point>()
  private gesture: Gesture | null = null
  private lastTap = { node: -2, at: 0 }
  private disposers: (() => void)[] = []

  constructor(private host: PointerHost) {
    const on = <K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (event: HTMLElementEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ) => {
      host.canvas.addEventListener(type, handler as EventListener, options)
      this.disposers.push(() => host.canvas.removeEventListener(type, handler as EventListener))
    }
    on('pointerdown', (e) => this.down(e))
    on('pointermove', (e) => this.move(e))
    on('pointerup', (e) => this.up(e, false))
    on('pointercancel', (e) => this.up(e, true))
    on('pointerleave', (e) => e.pointerType === 'mouse' && host.hover(-1, 0, 0))
    on('wheel', (e) => this.wheel(e), { passive: false })
    // a tap's follow-up click is cancelled: the map works from pointer events, and on a phone that click would land on
    // whatever the tap opened under the finger (a button on the details sheet)
    on('touchend', (e) => e.preventDefault(), { passive: false })
    on('contextmenu', (e) => {
      e.preventDefault()
      const at = this.local(e)
      const node = host.nodeAt(at.x, at.y, MOUSE_SLOP)
      if (node >= 0) host.unpin(node)
    })
  }

  destroy() {
    this.disposers.forEach((dispose) => dispose())
    this.disposers = []
  }

  private local(e: { clientX: number; clientY: number }): Point {
    const rect = this.host.canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  private down(e: PointerEvent) {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    this.host.canvas.setPointerCapture(e.pointerId)
    const at = this.local(e)
    this.pointers.set(e.pointerId, at)
    this.host.userMoved()
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      this.gesture = { kind: 'pinch', began: this.host.camera(), start: [a, b] }
      return
    }
    const node = this.host.nodeAt(at.x, at.y, e.pointerType === 'touch' ? TOUCH_SLOP : MOUSE_SLOP)
    this.gesture =
      node >= 0
        ? { kind: 'node', node, start: at, moved: false }
        : { kind: 'pan', start: at, camera: this.host.camera(), moved: false }
  }

  private move(e: PointerEvent) {
    const at = this.local(e)
    if (!this.pointers.has(e.pointerId)) {
      if (e.pointerType !== 'mouse') return
      const node = this.host.nodeAt(at.x, at.y, MOUSE_SLOP)
      this.host.hover(node, e.clientX, e.clientY)
      return
    }
    this.pointers.set(e.pointerId, at)
    const g = this.gesture
    if (!g) return
    if (g.kind === 'pinch') {
      const [a, b] = [...this.pointers.values()]
      if (a && b) this.host.setCamera(pinchCamera(g.began, g.start, [a, b]))
      return
    }
    g.moved = g.moved || Math.hypot(at.x - g.start.x, at.y - g.start.y) > TAP_SLOP
    if (!g.moved) return
    if (g.kind === 'pan') {
      this.host.setCamera({
        ...g.camera,
        tx: g.camera.tx + at.x - g.start.x,
        ty: g.camera.ty + at.y - g.start.y,
      })
    } else {
      this.host.dragNode(g.node, screenToWorld(this.host.camera(), at.x, at.y))
    }
  }

  private up(e: PointerEvent, cancelled: boolean) {
    const g = this.gesture
    this.pointers.delete(e.pointerId)
    this.gesture = null
    if (g?.kind === 'pinch') {
      // lifting one finger ends the pinch; the finger left down does not start a pan that jumps
      this.pointers.clear()
      return
    }
    if (!g || cancelled) return
    if (g.kind === 'node' && g.moved) return this.host.drop(g.node)
    if (g.kind === 'pan') {
      if (!g.moved) this.host.select(-1)
      return
    }
    const now = performance.now()
    if (this.lastTap.node === g.node && now - this.lastTap.at < DOUBLE_TAP_MS) {
      this.lastTap = { node: -2, at: 0 }
      this.host.toggleCollapse(g.node)
    } else {
      this.lastTap = { node: g.node, at: now }
      this.host.select(g.node)
    }
  }

  private wheel(e: WheelEvent) {
    e.preventDefault()
    const scale = e.ctrlKey ? 0.01 : e.deltaMode === 1 ? 0.05 : 0.0016
    this.host.zoomBy(Math.exp(-e.deltaY * scale), this.local(e))
  }
}
