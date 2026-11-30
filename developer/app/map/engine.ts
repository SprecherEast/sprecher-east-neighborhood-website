import { screenToWorld, type Camera, type Point } from './camera'
import { CameraRig } from './cameraRig'
import { boundsOf, type Force, type Points } from './arrange'
import { renderFrame } from './render'
import { neighbourInDirection, nodeAtPoint } from './hit'
import { planLayout } from './layoutPlan'
import { neighboursOf, visibility, type MapModel } from './model'
import type { Palette } from './palette'
import type { Route } from './path'
import { PointerInput } from './pointerInput'
import { cosmeticRunning, QUIET_MS } from './quiet'
import { screenRadius } from './scene'
import { easeToward, moveWithParts, placeNewcomers, snapToTarget } from './settle'
import type { Styles } from './style'

export type LayoutMode = 'free' | 'mind'

/** What the React side tells the engine; each is replaced, never changed in place, so a changed reference is a change. */
export type EngineInputs = {
  model: MapModel
  styles: Styles
  palette: Palette
  layout: LayoutMode
  layersOn: ReadonlySet<string>
  hiddenModules: ReadonlySet<string>
  collapsed: ReadonlySet<number>
  selected: number
  route: Route | null
  matches: ReadonlySet<number>
  gapNodes: ReadonlySet<number>
  /** False when the reader asked for reduced motion */
  motion: boolean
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

const FRAME_MS = 1000 / 30

/**
 * The map's engine: positions, layouts, the camera and the canvas frame loop (pointer input is `PointerInput`). It lives
 * outside React so that a frame never waits for a render, and it draws only while something moves or changes.
 */
export class MapEngine {
  private inputs!: EngineInputs
  private shown: boolean[] = []
  private display: Points = { x: new Float64Array(0), y: new Float64Array(0) }
  private target: Points = this.display
  private force: Force | null = null
  private pinned = new Set<number>()
  private born = new Map<number, number>()
  private hovered = -1
  private dpr = 1
  readonly rig = new CameraRig(
    (ids) => boundsOf(this.target, this.shown, ids),
    () => this.inputs.motion,
    () => this.redraw(),
  )
  private ctx: CanvasRenderingContext2D
  minimap: HTMLCanvasElement | null = null
  private minimapCamera: Camera = { tx: 0, ty: 0, k: 1 }
  private raf = 0
  private lastFrame = 0
  private dirty = true
  private activeUntil = 0 // cosmetic animation runs until then; each interaction pushes it out
  private ready = false
  private animating = false // something moved in the last frame
  private started = performance.now()
  private input: PointerInput

  constructor(
    private canvas: HTMLCanvasElement,
    private events: EngineEvents,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D
    this.input = new PointerInput({
      canvas,
      camera: () => this.camera,
      setCamera: (camera) => this.rig.set(camera),
      userMoved: () => this.rig.stop(),
      nodeAt: (x, y, slop) => this.nodeAt(x, y, slop),
      dragNode: (node, world) => this.dragNode(node, world),
      pin: (node) => this.pin(node),
      unpin: (node) => this.unpin(node),
      zoomBy: (factor, at) => this.rig.zoomBy(factor, at),
      hover: (node, x, y) => this.setHovered(node, x, y),
      select: (node) => this.events.onSelect(node),
      toggleCollapse: (node) => this.events.onToggleCollapse(node),
    })
  }

  private get camera(): Camera {
    return this.rig.camera
  }

  private get time() {
    return (performance.now() - this.started) / 1000
  }

  redraw() {
    this.dirty = true
    this.activeUntil = performance.now() + QUIET_MS
    this.schedule()
  }

  /** The place of a point of the overview map (CSS pixels inside it) in the world, for jumping around. */
  minimapToWorld(x: number, y: number): Point {
    return screenToWorld(this.minimapCamera, x, y)
  }

  /** Applies new inputs, laying out again only for what actually changed. */
  setInputs(next: EngineInputs) {
    const prev = this.inputs
    this.inputs = next
    const modelChanged = prev?.model !== next.model
    const visibleChanged =
      modelChanged || prev.collapsed !== next.collapsed || prev.hiddenModules !== next.hiddenModules
    const modeChanged = prev?.layout !== next.layout
    const layersChanged = prev?.layersOn !== next.layersOn && next.layout === 'free'
    if (modelChanged) {
      this.pinned = new Set()
      const blank = () => new Float64Array(next.model.nodes.length).fill(NaN)
      this.display = { x: blank(), y: blank() }
      this.born.clear()
    }
    if (visibleChanged) {
      this.shown = visibility(next.model, {
        collapsed: next.collapsed,
        hiddenModules: next.hiddenModules,
      })
    }
    if (modelChanged || modeChanged) this.relayout('fresh')
    else if (visibleChanged || layersChanged) this.relayout('keep')
    if (prev?.selected !== next.selected && next.selected >= 0 && !modelChanged)
      this.flyToNode(next.selected)
    this.redraw()
  }

  resize(width: number, height: number, dpr: number) {
    const first = this.rig.width === 0
    this.rig.width = width
    this.rig.height = height
    this.dpr = dpr
    this.canvas.width = Math.round(width * dpr)
    this.canvas.height = Math.round(height * dpr)
    if (first && this.inputs) this.rig.fit(false)
    this.redraw()
  }

  private relayout(from: 'fresh' | 'keep') {
    const { model, layout, layersOn, motion } = this.inputs
    const plan = planLayout({
      model,
      shown: this.shown,
      layout,
      layersOn,
      pinned: this.pinned,
      display: this.display,
      target: this.target,
      from,
    })
    this.target = plan.target
    this.force = plan.force
    placeNewcomers(model, this.shown, this.display, this.target, this.born, this.time)
    this.ready = from === 'keep' ? this.ready : false
    if (!motion) snapToTarget(this.display, this.target, this.shown)
    if (from === 'fresh') this.rig.followAll()
  }

  // ----- camera -------------------------------------------------------------------------------------------

  /** Flies to a node and its nearest connections, and keeps them framed while the layout settles. */
  flyToNode(node: number) {
    const near = neighboursOf(this.inputs.model, node, this.inputs.layersOn, this.shown)
    this.rig.fly([node, ...near].slice(0, 12))
  }

  // ----- nodes --------------------------------------------------------------------------------------------

  pin(node: number) {
    const fresh = !this.pinned.has(node)
    this.pinned.add(node)
    if (fresh) this.events.onPinnedChange(new Set(this.pinned))
    this.redraw()
  }

  unpin(node: number) {
    if (this.pinned.delete(node)) this.events.onPinnedChange(new Set(this.pinned))
  }

  unpinAll() {
    for (const node of [...this.pinned]) this.unpin(node)
  }

  private nodeAt(sx: number, sy: number, slop: number): number {
    const { model, styles } = this.inputs
    const radius = (i: number) => screenRadius(styles.nodes[model.nodes[i].type], this.camera.k)
    return nodeAtPoint(model, this.shown, this.display, this.camera, radius, sx, sy, slop)
  }

  neighbourInDirection(from: number, linked: number[], dx: number, dy: number): number {
    return neighbourInDirection(this.target, from, linked, dx, dy)
  }

  private setHovered(node: number, clientX: number, clientY: number) {
    if (node !== this.hovered) {
      this.hovered = node
      this.canvas.style.cursor = node >= 0 ? 'pointer' : ''
      this.redraw()
    }
    this.events.onHover(node, clientX, clientY)
  }

  private dragNode(node: number, world: Point) {
    const dx = world.x - this.display.x[node]
    const dy = world.y - this.display.y[node]
    moveWithParts(this.inputs.model, this.shown, [this.display, this.target], node, dx, dy)
    this.pin(node)
  }

  // ----- frame --------------------------------------------------------------------------------------------

  private schedule() {
    if (this.raf === 0 && typeof requestAnimationFrame === 'function') {
      this.raf = requestAnimationFrame((t) => this.frame(t))
    }
  }

  private frame(now: number) {
    this.raf = 0
    const dt = Math.min((now - (this.lastFrame || now - 16)) / 1000, 0.1)
    const cosmetic = cosmeticRunning(now, this.activeUntil, this.inputs.motion)
    // the cosmetic animations (a breathing halo, travelling light) run at half the rate, and stop when the map has been left alone
    if (!this.dirty && !this.animating && cosmetic && now - this.lastFrame < FRAME_MS) {
      this.schedule()
      return
    }
    this.lastFrame = now
    let moving = this.stepLayout(dt)
    const settled = this.force?.done ?? true
    moving = this.rig.step(dt, settled, moving) || moving
    if (!this.ready && settled && !moving) {
      this.ready = true
      this.events.onReady()
    }
    this.draw()
    this.dirty = false
    this.animating = moving
    if (moving || cosmetic) this.schedule()
  }

  private stepLayout(dt: number): boolean {
    const growing = Boolean(this.force && !this.force.done)
    if (growing) this.force?.tick(6)
    let moving = growing
    if (this.inputs.motion) {
      moving = easeToward(this.display, this.target, this.shown, 1 - Math.exp(-dt * 9)) || moving
    } else snapToTarget(this.display, this.target, this.shown)
    return moving
  }

  private draw() {
    if (this.rig.width === 0 || !this.inputs) return
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    const world = renderFrame(this.ctx, this.minimap, {
      inputs: this.inputs,
      shown: this.shown,
      display: this.display,
      camera: this.camera,
      width: this.rig.width,
      height: this.rig.height,
      hovered: this.hovered,
      pinned: this.pinned,
      born: this.born,
      time: this.time,
      dpr: this.dpr,
    })
    if (world) this.minimapCamera = world
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.input.destroy()
  }
}
