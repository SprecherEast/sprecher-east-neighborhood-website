import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel, visibility } from './model'
import { liftEdges } from './overview'
import { FOLLOW, tug } from './settle'

const model = buildModel(FIXTURE_GRAPH)
const at = (id: string) => indexIn(model, id)
const shown = visibility(model, { collapsed: new Set(), hiddenModules: new Set() })
const edges = liftEdges(model, shown, new Set(['data', 'code']))
const zeros = () => ({
  x: new Float64Array(model.nodes.length),
  y: new Float64Array(model.nodes.length),
})

describe('tug (dragging a part)', () => {
  it('moves the part all the way, and what it is linked to part of the way, stretching the links', () => {
    const display = zeros()
    tug(model, shown, edges, display, at('collection:events'), 10, 0)
    expect(display.x[at('collection:events')]).toBe(10)
    // events is linked to venues (data) and to the /events screen (code)
    expect(display.x[at('collection:venues')]).toBeCloseTo(10 * FOLLOW)
    expect(display.x[at('screen:/events')]).toBeCloseTo(10 * FOLLOW)
    expect(display.x[at('module:news')]).toBe(0)
  })

  it('carries a group’s own parts along with it in full', () => {
    const display = zeros()
    tug(model, shown, edges, display, at('module:news'), 0, 8)
    expect(display.y[at('collection:posts')]).toBe(8)
  })
})
