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

  it('makes a domain of each group node, in the order of the rank the scanner gives it and not the graph’s', () => {
    expect(model.nodes.filter((n) => n.type === 'architecture-group').map((n) => n.group)).toEqual([
      'business',
      'governance',
      'shell',
    ])
    expect(tree.domains.map((d) => d.key)).toEqual(['business', 'shell', 'governance'])
  })

  it('draws the groups by rank whatever their ranks are, and a group with no rank after the ranked ones', () => {
    const reranked = {
      ...FIXTURE_GRAPH,
      nodes: FIXTURE_GRAPH.nodes.map((n) =>
        n.id === 'architecture-group:business'
          ? { ...n, rank: undefined }
          : n.id === 'architecture-group:governance'
            ? { ...n, rank: 0 }
            : n,
      ),
    }
    const m = buildModel(reranked)
    expect(buildHierarchy(m, buildClusters(m)).domains.map((d) => d.key)).toEqual([
      'governance',
      'shell',
      'business',
    ])
  })

  it('names and describes each domain from its group node, and gives each its own colour', () => {
    expect(tree.domains.map((d) => [d.label, d.summary])).toEqual([
      ['Business areas', 'What the site does for neighbors.'],
      ['App shell', 'Routes and the composition roots.'],
      ['Governance', 'What we have agreed.'],
    ])
    expect(tree.domains.map((d) => d.tone)).toEqual([0, 1, 2])
  })

  it('puts each area in the domain of its group, whatever its id says', () => {
    expect(tree.domainOf.get('module:events')).toBe('business')
    expect(tree.domainOf.get('module:news')).toBe('business')
    expect(tree.domainOf.get('site:s')).toBe('shell')
    expect(tree.domainOf.get('group:decisions')).toBe('governance')
    expect(tree.domains.map((d) => [d.key, d.clusters.length])).toEqual([
      ['business', 2],
      ['shell', 1],
      ['governance', 1],
    ])
  })

  it('draws no domain for a group that holds no area, and none for the roots', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: [
        ...FIXTURE_GRAPH.nodes,
        {
          ...FIXTURE_GRAPH.nodes[0],
          id: 'architecture-group:kernel',
          type: 'architecture-group',
          name: 'Shared kernel',
          group: 'kernel',
        },
      ],
    }
    const m = buildModel(graph)
    const h = buildHierarchy(m, buildClusters(m))
    expect(h.domains.map((d) => d.key)).not.toContain('kernel')
    expect(h.domainOf.has('other')).toBe(false)
  })

  it('knows the part each area is named after, so it is drawn as the area', () => {
    expect(tree.areaPart.get('module:events')).toBe(indexIn(model, 'module:events'))
  })

  it('names every domain apart from the areas it holds, so a domain with one area still has a name of its own', () => {
    const clusters = buildClusters(model)
    for (const domain of tree.domains)
      for (const key of domain.clusters)
        expect(clusters.byKey.get(key)?.label.toLowerCase()).not.toBe(domain.label.toLowerCase())
  })
})
