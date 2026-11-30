import { describe, expect, it } from 'vitest'

import { areaName, buildClusters, OTHER_CLUSTER } from './clusters'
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
    expect(clusters.list.map((c) => c.tone)).toEqual([0, 1, 2])
  })

  it('names an area in title case, even when the scanner wrote it in lower case', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: FIXTURE_GRAPH.nodes.map((n) => (n.id === 'module:news' ? { ...n, name: 'seo' } : n)),
    }
    expect(buildClusters(buildModel(graph)).byKey.get('module:news')?.label).toBe('SEO')
  })

  it('calls the area of the site’s own parts "Site-wide", so it is never named like the root', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: FIXTURE_GRAPH.nodes.map((n) =>
        n.id === 'screen:/lonely' ? { ...n, module: 'site:s' } : n,
      ),
    }
    expect(buildClusters(buildModel(graph)).byKey.get('site:s')?.label).toBe('Site-wide')
  })

  it('keeps an acronym in capitals and a name already written with capitals as it is', () => {
    expect(areaName('seo')).toBe('SEO')
    expect(areaName('ui helpers')).toBe('UI helpers')
    expect(areaName('analytics')).toBe('Analytics')
    expect(areaName('UI kit')).toBe('UI kit')
    expect(areaName('iOS app')).toBe('iOS app')
  })

  it('puts a branch that holds parts at the head of its own group, so the group has a named hub', () => {
    // venues sits under events: events heads the group of both, rather than joining the content types
    const graph = {
      ...FIXTURE_GRAPH,
      edges: FIXTURE_GRAPH.edges.map((e) =>
        e.to === 'collection:venues' ? { ...e, from: 'collection:events' } : e,
      ),
    }
    const m = buildModel(graph)
    const c = buildClusters(m)
    expect(c.groupOf[indexIn(m, 'collection:events')]).toBe('collection:events')
    expect(c.groupOf[indexIn(m, 'collection:venues')]).toBe('collection:events')
    expect(c.groupOf[indexIn(m, 'screen:/events')]).toBe('module:events|kind:ui')
  })

  it('splits an area into the branches of its tree, so a large one opens as groups', () => {
    // venues and events hang straight off the area: they group with the others of their kind
    expect(clusters.groupOf[at('collection:venues')]).toBe('module:events|kind:data')
    expect(clusters.groupOf[at('collection:events')]).toBe('module:events|kind:data')
    expect(clusters.groupOf[at('screen:/events')]).toBe('module:events|kind:ui')
    expect(clusters.groupOf[at('module:events')]).toBe('module:events')
    expect(clusters.groupOf[at('screen:/lonely')]).toBe('other|kind:ui')
  })

  it('puts every part in exactly one cluster', () => {
    const total = clusters.list.reduce((sum, c) => sum + c.members.length, 0)
    expect(total).toBe(model.nodes.length)
  })
})
