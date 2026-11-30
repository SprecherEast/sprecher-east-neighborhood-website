import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'
import { defaultLayers } from './mapState'
import { buildModel } from './model'

const model = buildModel(FIXTURE_GRAPH)

describe('map state helpers', () => {
  it('opens with the tree and the common relationship layers the graph has', () => {
    expect([...defaultLayers(model)].sort()).toEqual(['code', 'data', 'structure'])
    expect(defaultLayers(model).has('rules')).toBe(false)
  })
})
