import type { Bounds } from './camera'
import type { MapModel, ModelEdge } from './model'

/** Positions in world units, one per node of the model (NaN for a node that is not placed). */
export type Points = { x: Float64Array; y: Float64Array }

/** The mind map lives in its own file; it is the free layout's starting point too */
export { radialLayout } from './radial'

export type ForceOptions = {
  /** Layer keys whose relationships pull on their ends; `structure` always does, the others only if listed */
  layers: ReadonlySet<string>
  pinned: ReadonlySet<number>
  /** Each node's radius in world units; big nodes keep the others further off. Without it all are small */
  radii?: ArrayLike<number>
  /** The lines that pull, when the caller has them already (the lines on screen); otherwise read from the model */
  links?: readonly ModelEdge[]
  /**
   * How much taller than wide the layout settles (1 for not at all): the forces work on heights divided by it and the
   * result is multiplied back, so a tall screen gets a tall map instead of a circle
   */
  stretch?: number
}

export type Force = {
  points: Points
  /** True once the layout has settled; it never moves again until a new one is made */
  readonly done: boolean
  /** Runs up to `count` steps and returns whether the layout is done */
  tick(count: number): boolean
}

const STEPS = 260
const REPEL_RADIUS = 90
const CELL = REPEL_RADIUS
const MIN_GAP = 24
const MAX_STEP = 30

/**
 * The free layout: nodes push each other apart, relationships pull their ends together, and every node
 * is drawn gently back toward where the mind map would put it, so each module keeps to its own region.
 * No randomness and a fixed number of cooling steps, so the same graph always settles in the same
 * place and then stops: nothing drifts.
 */
export function createForce(
  model: MapModel,
  shown: readonly boolean[],
  start: Points,
  options: ForceOptions,
): Force {
  const stretch = options.stretch ?? 1
  const x = Float64Array.from(start.x)
  // the forces work on `y`, the heights squashed by the stretch; `realY` is what the caller reads and may move
  const realY = Float64Array.from(start.y)
  const y = Float64Array.from(start.y, (v) => v / stretch)
  const home = { x: Float64Array.from(start.x), y: Float64Array.from(y) }
  const radius = (i: number) => options.radii?.[i] ?? 0
  let biggest = 0
  for (let i = 0; i < x.length; i++) if (shown[i]) biggest = Math.max(biggest, radius(i))
  // a cell as wide as the furthest two nodes may need to be apart, so only neighbouring cells are ever compared
  const cellSize = Math.max(CELL, biggest * 2 + MIN_GAP)
  const vx = new Float64Array(x.length)
  const vy = new Float64Array(y.length)
  const ids = model.nodes.flatMap((_, i) => (shown[i] ? [i] : []))
  const links = (options.links ?? model.edges).filter(
    (edge) =>
      (options.links !== undefined || edge.type === 'contains' || options.layers.has(edge.layer)) &&
      shown[edge.from] &&
      shown[edge.to],
  )
  // A pull is shared among a node's links, so a module that holds hundreds of parts does not throw them all at once
  const degree = new Int32Array(x.length)
  for (const edge of links) {
    degree[edge.from]++
    degree[edge.to]++
  }
  let step = 0
  const state: Force = {
    points: { x, y: realY },
    get done() {
      return step >= STEPS
    },
    tick(count) {
      if (step >= STEPS) return true
      // a part dragged or pinned by the reader moved `realY`: take it in before stepping
      for (const i of ids) y[i] = realY[i] / stretch
      for (let i = 0; i < count && step < STEPS; i++) {
        const alpha = Math.pow(1 - step / STEPS, 2)
        advance(alpha)
        step++
      }
      for (const i of ids) realY[i] = y[i] * stretch
      return step >= STEPS
    },
  }

  function advance(alpha: number) {
    repel(alpha)
    for (const edge of links) pull(edge, alpha)
    for (const i of ids) {
      vx[i] += (home.x[i] - x[i]) * 0.012 * alpha
      vy[i] += (home.y[i] - y[i]) * 0.012 * alpha
    }
    for (const i of ids) {
      if (options.pinned.has(i)) {
        vx[i] = 0
        vy[i] = 0
        continue
      }
      vx[i] *= 0.6
      vy[i] *= 0.6
      // no node moves more than a few of its own widths in one step, whatever pushes on it
      const speed = Math.hypot(vx[i], vy[i])
      if (speed > MAX_STEP) {
        vx[i] *= MAX_STEP / speed
        vy[i] *= MAX_STEP / speed
      }
      x[i] += vx[i]
      y[i] += vy[i]
    }
  }

  function repel(alpha: number) {
    const grid = new Map<number, number[]>()
    const key = (cx: number, cy: number) => cx * 73856093 + cy * 19349663
    for (const i of ids) {
      const k = key(Math.floor(x[i] / cellSize), Math.floor(y[i] / cellSize))
      const cell = grid.get(k)
      if (cell) cell.push(i)
      else grid.set(k, [i])
    }
    for (const a of ids) {
      const cx = Math.floor(x[a] / cellSize)
      const cy = Math.floor(y[a] / cellSize)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const b of grid.get(key(cx + dx, cy + dy)) ?? []) {
            if (b <= a) continue
            const reach = Math.max(REPEL_RADIUS, radius(a) + radius(b) + MIN_GAP * 2)
            let ex = x[b] - x[a]
            let ey = y[b] - y[a]
            let d = Math.hypot(ex, ey)
            if (d >= reach) continue
            if (d < 0.01) {
              // two nodes on one spot are parted along a fixed direction made from their positions
              ex = Math.cos(a * 2.399963)
              ey = Math.sin(a * 2.399963)
              d = 0.01
            }
            const push = ((reach - d) / reach) * 3.2 * (alpha + 0.15)
            const ux = ex / d
            const uy = ey / d
            vx[a] -= ux * push
            vy[a] -= uy * push
            vx[b] += ux * push
            vy[b] += uy * push
          }
        }
      }
    }
    // a hard floor on how close two nodes may end up, applied at the end by the last steps
    if (alpha < 0.02) separate(grid, key)
  }

  function separate(grid: Map<number, number[]>, key: (cx: number, cy: number) => number) {
    for (const a of ids) {
      const cx = Math.floor(x[a] / cellSize)
      const cy = Math.floor(y[a] / cellSize)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const b of grid.get(key(cx + dx, cy + dy)) ?? []) {
            if (b <= a) continue
            const ex = x[b] - x[a]
            const ey = y[b] - y[a]
            const d = Math.hypot(ex, ey)
            const floor = Math.max(MIN_GAP, radius(a) + radius(b) + 4)
            if (d >= floor || d < 0.0001) continue
            const move = (floor - d) / 2
            if (!options.pinned.has(a)) {
              x[a] -= (ex / d) * move
              y[a] -= (ey / d) * move
            }
            if (!options.pinned.has(b)) {
              x[b] += (ex / d) * move
              y[b] += (ey / d) * move
            }
          }
        }
      }
    }
  }

  function pull(edge: ModelEdge, alpha: number) {
    const structural = edge.type === 'contains'
    const ends = radius(edge.from) + radius(edge.to)
    const rest = (structural ? 70 : 160) + ends
    const share = 1 / Math.min(degree[edge.from], degree[edge.to])
    const strength = (structural ? 0.35 : 0.1) * share * (alpha + 0.2)
    const ex = x[edge.to] - x[edge.from]
    const ey = y[edge.to] - y[edge.from]
    const d = Math.hypot(ex, ey) || 0.01
    const force = (d - rest) * strength
    const ux = ex / d
    const uy = ey / d
    vx[edge.from] += ux * force
    vy[edge.from] += uy * force
    vx[edge.to] -= ux * force
    vy[edge.to] -= uy * force
  }

  return state
}

/** The box around the shown nodes (a point at the origin when there are none). */
export function boundsOf(
  points: Points,
  shown: readonly boolean[],
  among?: readonly number[],
): Bounds {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const each = (i: number) => {
    if (!shown[i] || Number.isNaN(points.x[i])) return
    minX = Math.min(minX, points.x[i])
    maxX = Math.max(maxX, points.x[i])
    minY = Math.min(minY, points.y[i])
    maxY = Math.max(maxY, points.y[i])
  }
  if (among) among.forEach(each)
  else shown.forEach((_, i) => each(i))
  return minX === Infinity ? { minX: 0, minY: 0, maxX: 0, maxY: 0 } : { minX, minY, maxX, maxY }
}
