import { createForce, radialLayout, type Force, type Points } from './arrange'
import type { LayoutMode } from './engine'
import type { MapModel, ModelEdge } from './model'

export type LayoutPlan = { target: Points; force: Force | null }

type PlanInput = {
  model: MapModel
  shown: readonly boolean[]
  layout: LayoutMode
  /** The lines on screen: the free layout pulls their ends together */
  edges: readonly ModelEdge[]
  /** Each node's radius in world units, so a big node gets room */
  radii: ArrayLike<number>
  pinned: ReadonlySet<number>
  /** Where the nodes are now, for a pinned node in the mind map and for the nodes that stay put */
  display: Points
  target: Points
  /** `fresh` starts from the mind map's places, always the same; `keep` starts from where the nodes are */
  from: 'fresh' | 'keep'
  /** How much taller than wide to make the layout (1 for none), so it fills the free area (`stretchFor`) */
  stretch: number
}

/**
 * How much taller than wide to make a layout for the free area the panels leave (width and height in pixels): up to
 * 1.8 on a tall phone, down to 0.6 on a wide strip, so the map fills the space it has.
 */
export function stretchFor(width: number, height: number): number {
  if (width <= 0 || height <= 0) return 1
  return Math.max(0.6, Math.min(1.8, height / width / 0.75))
}

function stretched(points: Points, by: number): Points {
  if (by !== 1) for (let i = 0; i < points.y.length; i++) points.y[i] *= by
  return points
}

const FREE_START_SCALE = 0.55

/** The places the nodes are heading for: the mind map at once, or the free layout's settling force. */
export function planLayout(input: PlanInput): LayoutPlan {
  const { model, shown, layout, edges, radii, pinned, display, target, from, stretch } = input
  if (layout === 'mind') {
    const places = stretched(radialLayout(model, shown, radii), stretch)
    pinned.forEach((i) => {
      if (Number.isNaN(display.x[i])) return
      places.x[i] = display.x[i]
      places.y[i] = display.y[i]
    })
    return { target: places, force: null }
  }
  const start =
    from === 'fresh'
      ? stretched(scaledRadial(model, shown, radii), stretch)
      : keepPlaces(model, shown, target)
  // the tree always holds the layout together, even with its lines switched off
  const links = edges.some((edge) => edge.type === 'contains')
    ? edges
    : edges.concat(model.edges.filter((e) => e.type === 'contains' && shown[e.from] && shown[e.to]))
  const force = createForce(model, shown, start, {
    layers: new Set(),
    links,
    pinned,
    radii,
    stretch,
  })
  return { target: force.points, force }
}

function scaledRadial(
  model: MapModel,
  shown: readonly boolean[],
  radii: ArrayLike<number>,
): Points {
  const start = radialLayout(model, shown, radii)
  for (let i = 0; i < start.x.length; i++) {
    start.x[i] *= FREE_START_SCALE
    start.y[i] *= FREE_START_SCALE
  }
  return start
}

/** The current places; a node newly shown starts beside its parent, spread by a fixed angle, so nothing is random. */
function keepPlaces(model: MapModel, shown: readonly boolean[], target: Points): Points {
  const start = { x: Float64Array.from(target.x), y: Float64Array.from(target.y) }
  for (let i = 0; i < start.x.length; i++) {
    if (!shown[i]) {
      start.x[i] = NaN
      start.y[i] = NaN
    } else if (Number.isNaN(start.x[i])) {
      const parent = model.parent[i]
      const has = parent >= 0 && !Number.isNaN(target.x[parent])
      const angle = i * 2.399963
      start.x[i] = has ? target.x[parent] + Math.cos(angle) * 6 : 0
      start.y[i] = has ? target.y[parent] + Math.sin(angle) * 6 : 0
    }
  }
  return start
}
