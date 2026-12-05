import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { buildView, endId, partId, type ViewInput } from './view'

const input: ViewInput = {
  rootOpen: true,
  modulesOpen: new Set(['business']),
  open: new Set(['module:events']),
  hidden: new Set(),
  layersOn: new Set(['structure', 'data', 'code']),
  reveal: { endpoints: 'off', tables: 'all' },
}

function linesOf(extra: { from: string; to: string }[]) {
  const graph = {
    ...FIXTURE_GRAPH,
    edges: [
      ...FIXTURE_GRAPH.edges,
      ...extra.map((e) => ({ ...e, type: 'references', layer: 'data', count: 1, via: [] })),
    ],
  }
  const model = buildModel(graph)
  const clusters = buildClusters(model)
  const v = buildView(model, clusters, buildHierarchy(model, clusters), input)
  const a = partId(indexIn(model, 'collection:venues'))
  const b = partId(indexIn(model, 'collection:events'))
  return {
    pair: v.links.filter(
      (l) => !l.tree && [endId(l.source), endId(l.target)].sort().join() === [a, b].sort().join(),
    ),
  }
}

describe('a relationship that runs both ways', () => {
  it('is one line marked two-way, its count adding both', () => {
    const { pair } = linesOf([{ from: 'collection:venues', to: 'collection:events' }])
    expect(pair).toHaveLength(1)
    expect(pair[0].twoWay).toBe(true)
    expect(pair[0].count).toBe(2)
  })

  it('stays one-way, and one line, where it runs one way only', () => {
    const { pair } = linesOf([])
    expect(pair).toHaveLength(1)
    expect(pair[0].twoWay).toBeFalsy()
  })
})
