import { describe, expect, it } from 'vitest'

import { buildClusters, OTHER_CLUSTER } from './clusters'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const at = (id: string) => indexIn(model, id)

describe('buildClusters', () => {
  it('groups the parts by the area the scanner gave them, the area node with its parts', () => {
    expect(clusters.clusterOf[at('collection:venues')]).toBe('module:events')
    expect(clusters.clusterOf[at('module:events')]).toBe('module:events')
    expect(clusters.byKey.get('module:events')?.members).toHaveLength(4)
  })

  it('keeps parts with no area together instead of leaving them loose', () => {
    expect(clusters.clusterOf[at('site:s')]).toBe(OTHER_CLUSTER)
    expect(clusters.clusterOf[at('screen:/lonely')]).toBe(OTHER_CLUSTER)
    expect(clusters.byKey.get(OTHER_CLUSTER)?.label).toBe('Other parts')
  })

  it('names a cluster after its area node, lists the largest first, and gives each its own colour', () => {
    expect(clusters.list[0].key).toBe('module:events')
    expect(clusters.byKey.get('module:news')?.label).toBe('News')
    const tones = clusters.list.map((c) => c.tone)
    expect(new Set(tones).size).toBe(tones.length)
  })

  it('puts every part in exactly one cluster', () => {
    const total = clusters.list.reduce((sum, c) => sum + c.members.length, 0)
    expect(total).toBe(model.nodes.length)
  })
})
