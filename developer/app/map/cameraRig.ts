import {
  fitBoundsInside,
  fitPadding,
  framingCamera,
  lerpCamera,
  zoomAt,
  type Bounds,
  type Camera,
  type Insets,
  type Point,
} from './camera'

/**
 * The map's camera and everything that moves it: the reader's pans and zooms, flights to a node, and "following" a
 * few nodes while the layout settles. Any move by the reader ends the camera's own movement at once.
 */
export class CameraRig {
  camera: Camera = { tx: 0, ty: 0, k: 1 }
  insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 }
  width = 0
  height = 0
  private goal: Camera | null = null
  /** The nodes kept in frame (null ids: the whole map) until the reader moves the view */
  private following: { ids: number[] | null } | null = null

  /**
   * `boundsOf(ids)` is the box around those nodes (all shown nodes when none are given); `motion()` says whether
   * movement may be animated; `changed()` asks for a redraw.
   */
  constructor(
    private boundsOf: (ids?: number[]) => Bounds,
    private motion: () => boolean,
    private changed: () => void,
  ) {}

  set(camera: Camera) {
    this.camera = camera
    this.changed()
  }

  /** Moves to `camera`, flying there when motion is allowed. */
  moveTo(camera: Camera, animate: boolean) {
    if (animate && this.motion()) this.goal = camera
    else {
      this.camera = camera
      this.goal = null
    }
    this.changed()
  }

  fit(animate = true) {
    if (this.width === 0) return
    this.moveTo(this.wholeMap(), animate)
  }

  /** Keeps the whole map in frame while it settles. */
  followAll() {
    this.following = { ids: null }
  }

  /** Flies to the nodes and keeps them framed while the layout settles. */
  fly(ids: number[]) {
    this.following = { ids }
    this.moveTo(this.framing(ids), true)
  }

  stop() {
    this.following = null
    this.goal = null
  }

  zoomBy(factor: number, at?: Point) {
    this.stop()
    this.set(zoomAt(this.camera, at?.x ?? this.width / 2, at?.y ?? this.height / 2, factor))
  }

  panBy(dx: number, dy: number) {
    this.stop()
    this.set({ ...this.camera, tx: this.camera.tx + dx, ty: this.camera.ty + dy })
  }

  centerOn(world: Point) {
    this.stop()
    this.set({
      ...this.camera,
      tx: this.width / 2 - world.x * this.camera.k,
      ty: this.height / 2 - world.y * this.camera.k,
    })
  }

  private wholeMap(): Camera {
    return fitBoundsInside(
      this.boundsOf(),
      this.width,
      this.height,
      this.insets,
      fitPadding(this.width, this.height, this.insets),
    )
  }

  private framing(ids: number[]): Camera {
    return framingCamera(this.boundsOf(ids), this.width, this.height, this.insets, ids.length > 1)
  }

  /** One frame of the camera's own movement. True while it is still moving. */
  step(dt: number, layoutSettled: boolean, layoutMoving: boolean): boolean {
    if (this.following && this.width > 0) {
      const ids = this.following.ids
      this.goal = ids ? this.framing(ids) : this.wholeMap()
    }
    const goal = this.goal
    if (!goal) return false
    this.camera = lerpCamera(this.camera, goal, this.motion() ? 1 - Math.exp(-dt * 5) : 1)
    const close =
      Math.abs(this.camera.tx - goal.tx) < 0.5 &&
      Math.abs(this.camera.ty - goal.ty) < 0.5 &&
      Math.abs(this.camera.k / goal.k - 1) < 0.002
    if (!close) return true
    this.camera = goal
    if (!this.following || layoutSettled) this.goal = null
    if (this.following && layoutSettled && !layoutMoving) this.following = null
    return false
  }
}
