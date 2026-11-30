import { describe, expect, it } from 'vitest'

import { boundsOf } from './arrange'
import { FIXTURE_GRAPH } from './fixture'
import { planLayout } from './layoutPlan'
import { buildModel, visibility } from './model'
import { liftEdges } from './overview'

const model = buildModel(FIXTURE_GRAPH)
const shown = visibility(model, { collapsed: new Set(), hiddenModules: new Set() })
const blank = () => new Float64Array(model.nodes.length).fill(NaN)

function plan(layout: 'free' | 'mind', stretch: number) {
  const result = planLayout({
    model,
    shown,
    layout,
    edges: liftEdges(model, shown, new Set(['structure', 'data', 'code'])),
    radii: new Float64Array(model.nodes.length).fill(8),
    pinned: new Set(),
    display: { x: blank(), y: blank() },
    target: { x: blank(), y: blank() },
    from: 'fresh',
    stretch,
  })
  result.force?.tick(10000)
  const b = boundsOf(result.target, shown)
  return (b.maxY - b.minY) / (b.maxX - b.minX)
}

describe('planLayout', () => {
  it('stretches the map to the shape of a tall screen, in both layouts', () => {
    expect(plan('mind', 1.8)).toBeGreaterThan(plan('mind', 1) * 1.5)
    expect(plan('free', 1.8)).toBeGreaterThan(plan('free', 1) * 1.5)
  })
})
