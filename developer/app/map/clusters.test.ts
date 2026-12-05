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

  it('keeps the site and the group nodes, which are roots and no part of an area, in a cluster of their own', () => {
    for (const id of ['site:s', 'architecture-group:business', 'architecture-group:shell'])
      expect(clusters.clusterOf[at(id)]).toBe(OTHER_CLUSTER)
    expect(clusters.byKey.get(OTHER_CLUSTER)?.label).toBe('Other parts')
  })

  it('keeps the parts a group holds outside any area together, in that group, instead of leaving them loose', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: FIXTURE_GRAPH.nodes.map((n) =>
        n.id === 'screen:/lonely' || n.id === 'screen:/about' ? { ...n, module: '' } : n,
      ),
    }
    const c = buildClusters(buildModel(graph))
    const key = c.clusterOf[indexIn(buildModel(graph), 'screen:/lonely')]
    expect(key).toBe(`${OTHER_CLUSTER}:shell`)
    expect(c.byKey.get(key)).toMatchObject({ label: 'Other parts', group: 'shell' })
  })

  it('gives each area the group of its own node, so the map can put it under that group', () => {
    expect(clusters.byKey.get('module:events')?.group).toBe('business')
    expect(clusters.byKey.get('group:decisions')?.group).toBe('governance')
    expect(clusters.byKey.get('site:s')?.group).toBe('shell')
  })

  it('splits an area that holds parts of two groups into one area per group', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: FIXTURE_GRAPH.nodes.map((n) =>
        n.id === 'screen:/lonely' ? { ...n, module: 'module:events' } : n,
      ),
    }
    const m = buildModel(graph)
    const c = buildClusters(m)
    expect(c.clusterOf[indexIn(m, 'screen:/lonely')]).toBe('module:events|shell')
    expect(c.clusterOf[indexIn(m, 'collection:events')]).toBe('module:events|business')
    expect(c.byKey.get('module:events|shell')?.group).toBe('shell')
    expect(c.byKey.get('module:events|business')?.group).toBe('business')
  })

  it('names each half of a split area apart: the site-wide parts by what each half holds, any other by its domain', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: [
        ...FIXTURE_GRAPH.nodes.map((n) =>
          n.id === 'screen:/lonely' ? { ...n, module: 'site:s' } : n,
        ),
        {
          ...FIXTURE_GRAPH.nodes[0],
          id: 'endpoint:x',
          type: 'endpoint',
          name: 'x',
          module: 'site:s',
          group: 'services',
        },
        {
          ...FIXTURE_GRAPH.nodes[0],
          id: 'screen:/odd',
          type: 'screen',
          name: '/odd',
          module: 'module:events',
          group: 'shell',
        },
      ],
    }
    const c = buildClusters(buildModel(graph))
    expect(c.byKey.get('site:s|shell')?.label).toBe('Site-wide routes')
    expect(c.byKey.get('site:s|services')?.label).toBe('Site-wide API endpoints')
    expect(c.byKey.get('module:events|shell')?.label).toBe('Events in App shell')
    expect(c.byKey.get('module:events|business')?.label).toBe('Events in Business areas')
  })

  it('names the service helper and the shell’s routes by what they are, never by their group’s name', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: [
        ...FIXTURE_GRAPH.nodes,
        {
          ...FIXTURE_GRAPH.nodes[0],
          id: 'platform-area:service',
          type: 'platform-area',
          name: 'Platform services',
          module: 'platform-area:service',
          group: 'services',
        },
      ],
    }
    expect(buildClusters(buildModel(graph)).byKey.get('platform-area:service')?.label).toBe(
      'Service helper',
    )
    const app = {
      ...FIXTURE_GRAPH,
      nodes: [
        ...FIXTURE_GRAPH.nodes,
        {
          ...FIXTURE_GRAPH.nodes[0],
          id: 'feature:app',
          type: 'feature',
          name: 'App shell',
          module: 'feature:app',
          group: 'shell',
        },
      ],
    }
    expect(buildClusters(buildModel(app)).byKey.get('feature:app')?.label).toBe(
      'Routes and layouts',
    )
  })

  it('names a cluster after its area node, lists the largest first, and gives each its own colour', () => {
    expect(clusters.list[0].key).toBe('module:events')
    expect(clusters.byKey.get('module:news')?.label).toBe('News')
    expect(clusters.list.map((c) => c.tone)).toEqual(clusters.list.map((_, i) => i))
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
    expect(clusters.groupOf[at('screen:/lonely')]).toBe('site:s|kind:ui')
  })

  it('puts every part in exactly one cluster', () => {
    const total = clusters.list.reduce((sum, c) => sum + c.members.length, 0)
    expect(total).toBe(model.nodes.length)
  })
})
