import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { dataClusters, defaultLayers, reveal, soloClusters } from './mapState'
import { buildModel } from './model'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)

describe('map state helpers', () => {
  it('opens with the tree and the common relationship layers the graph has', () => {
    expect([...defaultLayers(model)].sort()).toEqual(['code', 'data', 'structure'])
    expect(defaultLayers(model).has('rules')).toBe(false)
  })

  it('"only" hides every cluster but the one asked for', () => {
    expect([...soloClusters(clusters, 'module:news')].sort()).toEqual(['module:events', 'other'])
  })

  it('the data-model view opens the clusters that hold content types', () => {
    expect([...dataClusters(model, clusters)].sort()).toEqual(['module:events', 'module:news'])
  })

  it('reveal opens a part’s cluster and switches it on', () => {
    const part = indexIn(model, 'collection:posts')
    const next = reveal(clusters, part, new Set(), new Set(['module:news']))
    expect([...next.open]).toEqual(['module:news'])
    expect(next.hidden.size).toBe(0)
  })

  it('reveal gives back the same sets when the part is already drawn', () => {
    const open = new Set(['module:news'])
    const hidden = new Set<string>()
    const next = reveal(clusters, indexIn(model, 'collection:posts'), open, hidden)
    expect(next.open).toBe(open)
    expect(next.hidden).toBe(hidden)
  })
})
