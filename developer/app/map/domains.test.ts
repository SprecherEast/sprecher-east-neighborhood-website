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

  it('names every domain apart from the areas it holds, so a domain with one area still has a name of its own', () => {
    const work = {
      ...FIXTURE_GRAPH.nodes[1],
      id: 'group:how-we-work',
      type: 'group',
      name: 'How we work',
      module: 'group:how-we-work',
      aliases: [],
    }
    const graph = { ...FIXTURE_GRAPH, nodes: [...FIXTURE_GRAPH.nodes, work] }
    const m = buildModel(graph)
    const clusters = buildClusters(m)
    const h = buildHierarchy(m, clusters)
    expect(h.domainOf.get('group:how-we-work')).toBe('work')
    for (const domain of h.domains)
      for (const key of domain.clusters)
        expect(clusters.byKey.get(key)?.label.toLowerCase()).not.toBe(domain.label.toLowerCase())
  })
})
