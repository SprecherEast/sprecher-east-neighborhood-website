import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'

describe('buildHierarchy', () => {
  const model = buildModel(FIXTURE_GRAPH)
  const tree = buildHierarchy(model, buildClusters(model))

  it('roots the map in the site’s own node', () => {
    expect(tree.rootLabel).toBe('Sprecher East')
  })

  it('puts each area in the domain its kind of folder belongs to, and the rest in the last', () => {
    expect(tree.domainOf.get('module:events')).toBe('site')
    expect(tree.domainOf.get('other')).toBe('tools')
    expect(tree.domains.map((d) => [d.key, d.clusters.length])).toEqual([
      ['site', 2],
      ['tools', 1],
    ])
  })

  it('knows the part each area is named after, so it is drawn as the area', () => {
    expect(tree.areaPart.get('module:events')).toBe(indexIn(model, 'module:events'))
  })
})
