import { createForce, radialLayout, type Force, type Points } from './arrange'
import type { LayoutMode } from './engine'
import type { MapModel } from './model'

export type LayoutPlan = { target: Points; force: Force | null }

type PlanInput = {
  model: MapModel
  shown: readonly boolean[]
  layout: LayoutMode
  layersOn: ReadonlySet<string>
  pinned: ReadonlySet<number>
  /** Where the nodes are now, for a pinned node in the mind map and for the nodes that stay put */
  display: Points
  target: Points
  /** `fresh` starts from the mind map's places, always the same; `keep` starts from where the nodes are */
  from: 'fresh' | 'keep'
}

const FREE_START_SCALE = 0.55

/** The places the nodes are heading for: the mind map at once, or the free layout's settling force. */
export function planLayout(input: PlanInput): LayoutPlan {
  const { model, shown, layout, layersOn, pinned, display, target, from } = input
  if (layout === 'mind') {
    const places = radialLayout(model, shown)
    pinned.forEach((i) => {
      if (Number.isNaN(display.x[i])) return
      places.x[i] = display.x[i]
      places.y[i] = display.y[i]
    })
    return { target: places, force: null }
  }
  const start = from === 'fresh' ? scaledRadial(model, shown) : keepPlaces(model, shown, target)
  const force = createForce(model, shown, start, { layers: layersOn, pinned })
  return { target: force.points, force }
}

function scaledRadial(model: MapModel, shown: readonly boolean[]): Points {
  const start = radialLayout(model, shown)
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
