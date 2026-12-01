import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'
import { controlsFoldKey, defaultLayers, drillKey, switchesKey } from './mapState'
import { buildModel } from './model'

const model = buildModel(FIXTURE_GRAPH)

describe('map state helpers', () => {
  it('opens with the tree and the common relationship layers the graph has', () => {
    expect([...defaultLayers(model)].sort()).toEqual(['code', 'data', 'structure'])
    expect(defaultLayers(model).has('rules')).toBe(false)
  })
})

describe('drillKey', () => {
  const base = {
    rootOpen: true,
    modulesOpen: new Set(['site']),
    open: new Set(['module:events']),
    hidden: new Set<string>(),
    reveal: { endpoints: 'off', tables: 'off' } as const,
  }

  it('changes when a layer switch reveals or hides parts, so the camera frames what they add once it settles', () => {
    const before = drillKey(base)
    expect(drillKey({ ...base, reveal: { endpoints: 'all', tables: 'off' } })).not.toBe(before)
    expect(drillKey({ ...base, reveal: { endpoints: 'off', tables: 'busy' } })).not.toBe(before)
  })

  it('changes with what is opened, closed or switched off, and not otherwise', () => {
    const before = drillKey(base)
    expect(drillKey({ ...base })).toBe(before)
    expect(drillKey({ ...base, open: new Set() })).not.toBe(before)
    expect(drillKey({ ...base, hidden: new Set(['module:news']) })).not.toBe(before)
  })
})

describe('controlsFoldKey', () => {
  it('changes with each pick and each Expand all or Collapse, which fold the controls at once', () => {
    const before = controlsFoldKey('p1', 0)
    expect(controlsFoldKey('p2', 0)).not.toBe(before)
    expect(controlsFoldKey('p1', 1)).not.toBe(before)
    expect(controlsFoldKey('p1', 0)).toBe(before)
  })
})

describe('switchesKey', () => {
  it('changes with each table or endpoint switch, which fold the controls once the reader leaves them', () => {
    const off = { endpoints: 'off', tables: 'off' } as const
    expect(switchesKey({ endpoints: 'off', tables: 'all' })).not.toBe(switchesKey(off))
    expect(switchesKey({ endpoints: 'busy', tables: 'off' })).not.toBe(switchesKey(off))
  })
})
