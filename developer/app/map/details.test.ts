import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { chipsOf, isFolder, partDetails, placeOf } from './details'
import { areaDetails, domainDetails, rootDetails } from './detailsHubs'
import { buildHierarchy, partsOf } from './domains'
import { fieldKind, kindCounts } from './fieldKinds'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import type { MapGraph } from './types'

const graph: MapGraph = {
  ...FIXTURE_GRAPH,
  nodes: [
    ...FIXTURE_GRAPH.nodes.map((n) =>
      n.id === 'screen:/events'
        ? {
            ...n,
            summary: 'The calendar.',
            aliases: ['calendar page'],
            watchOuts: ['Times are local.'],
            facts: [
              { label: 'Address', value: '/events' },
              { label: 'Issues', value: '#12, #40' },
            ],
          }
        : n,
    ),
    {
      ...FIXTURE_GRAPH.nodes[7],
      id: 'endpoint:rest:/api/events',
      type: 'endpoint',
      name: '/api/events',
      module: 'module:events',
      group: 'business',
      facts: [
        { label: 'Address', value: '/api/events' },
        { label: 'Methods', value: 'GET, POST' },
      ],
    },
  ],
  edges: [
    ...FIXTURE_GRAPH.edges,
    {
      from: 'endpoint:rest:/api/events',
      to: 'collection:events',
      type: 'exposes',
      layer: 'code',
      count: 1,
      via: [],
    },
    {
      from: 'module:events',
      to: 'endpoint:rest:/api/events',
      type: 'contains',
      layer: 'structure',
      count: 1,
      via: [],
    },
  ],
}
const model = buildModel(graph)
const clusters = buildClusters(model)
const tree = buildHierarchy(model, clusters)
const at = (id: string) => indexIn(model, id)

describe('where a part is, and what opens it', () => {
  it('puts the site and the group nodes in no area, and every other part in its own', () => {
    expect(placeOf(clusters, at('site:s'))).toBe('')
    expect(placeOf(clusters, at('architecture-group:business'))).toBe('')
    expect(placeOf(clusters, at('screen:/events'))).toBe('Events')
    expect(
      partDetails(model, clusters, tree, at('architecture-group:business')).glance.map(
        (g) => g.label,
      ),
    ).not.toContain('Area')
  })

  it('drops the group chip when it only repeats the kind', () => {
    expect(chipsOf('business area', 'Business areas')).toEqual(['business area'])
    expect(chipsOf('screen', 'Business areas')).toEqual(['screen', 'Business areas'])
    expect(chipsOf('layer', '')).toEqual(['layer'])
  })

  it('calls a path with no extension a folder, and one with an extension a file', () => {
    expect(isFolder('src/modules/events/domain')).toBe(true)
    expect(isFolder('.github/workflows')).toBe(true)
    expect(isFolder('package.json')).toBe(false)
    expect(isFolder('docs/knowledge/scheduled-tasks.md')).toBe(false)
  })
})

describe('partDetails', () => {
  it('gives a screen its route, its area, its tables, its watch-outs and its issues, and nothing empty', () => {
    const d = partDetails(model, clusters, tree, at('screen:/events'))
    expect(d.chips).toEqual(['screen', 'Business areas'])
    expect(d.glance.find((g) => g.label === 'Route')).toMatchObject({
      value: '/events',
      mono: true,
    })
    expect(d.glance.find((g) => g.label === 'Area')).toMatchObject({
      value: 'Events',
      part: at('module:events'),
    })
    expect(d.tables.map((t) => t.name)).toEqual(['events'])
    expect(d.stats.map((s) => s.label)).toEqual(['tables', 'watch-outs'])
    expect(d.stats[1].warn).toBe(true)
    expect(d.issues).toEqual([12, 40])
    expect(d.aliases).toEqual(['calendar page'])
    expect(d.lists).toEqual([])
    expect(d.fields).toEqual([])
  })

  it('gives a table its columns with their kinds, and the parts that point at it through a field', () => {
    const d = partDetails(model, clusters, tree, at('collection:events'))
    expect(d.fields.map((f) => [f.name, f.kind, f.target])).toEqual([
      ['venue', 'link', at('collection:venues')],
    ])
    expect(d.referencedBy.map((r) => r.name)).toEqual(['posts'])
    expect(d.lists.find((l) => l.key === 'shares')).toBeUndefined()
  })

  it('gives an endpoint its verbs and, for a REST one, the documents of its table as its payload', () => {
    const d = partDetails(model, clusters, tree, at('endpoint:rest:/api/events'))
    expect(d.verbs).toEqual(['GET', 'POST'])
    expect(d.payload).toEqual([
      { where: 'document', fields: [expect.objectContaining({ name: 'venue' })] },
    ])
    expect(d.fields).toEqual([])
  })
})

describe('the hubs’ details', () => {
  it('gives the root its size, its domains and its most connected parts', () => {
    const d = rootDetails(model, clusters, tree)
    expect(d.stats.find((s) => s.label === 'tables')?.value).toBe(4)
    expect(d.hubs.items.map((h) => h.name)).toEqual(['Business areas', 'App shell', 'Governance'])
    expect(d.parts.items[0].count).toBeGreaterThan(0)
    // the areas' own parts are the areas, listed with their domains, not among the parts
    expect(d.parts.items.map((p) => p.name)).not.toContain('Events')
  })

  it('gives a group its areas and the other groups it is joined to, counting the parts its areas show', () => {
    const d = domainDetails(model, clusters, tree, 'business')
    expect(d.hubs.items.map((h) => h.id)).toEqual(['c:module:events', 'c:module:news'])
    // each area's parts, not its own node: what opening it draws
    const shown = ['module:events', 'module:news'].map((k) => partsOf(clusters, tree, k).length)
    expect(d.stats).toEqual([
      { label: 'areas', value: 2 },
      { label: 'parts', value: shown[0] + shown[1] },
    ])
    expect(d.hubs.items.map((h) => h.side)).toEqual(shown.map((n) => `${n} parts`))
  })

  it('names every group it is joined to, leaving out a line to the site or a group node', () => {
    const joined = {
      ...graph,
      edges: [
        ...graph.edges,
        {
          from: 'screen:/lonely',
          to: 'collection:events',
          type: 'uses',
          layer: 'code',
          count: 1,
          via: [],
        },
        { from: 'screen:/events', to: 'site:s', type: 'uses', layer: 'code', count: 1, via: [] },
      ],
    }
    const m = buildModel(joined)
    const c = buildClusters(m)
    const links = domainDetails(m, c, buildHierarchy(m, c), 'business').links
    expect(links.map((l) => l.name)).toEqual(['App shell'])
    for (const row of links) expect(row.name).not.toBe('')
  })

  it('lists every part of an area, linked or not, and counts the same parts on its tile', () => {
    const d = areaDetails(model, clusters, tree, 'module:events')
    const count = partsOf(clusters, tree, 'module:events').length
    expect(d.parts.items).toHaveLength(count)
    expect(d.stats.find((s) => s.label === 'parts')?.value).toBe(count)
  })

  it('lists what a domain folded onto its one area holds as parts, as the map draws it', () => {
    const d = domainDetails(model, clusters, tree, 'shell')
    expect(d.hubs.items).toEqual([])
    expect(d.stats).toEqual([{ label: 'parts', value: 2 }])
    expect(d.parts.items.map((p) => p.name).sort()).toEqual(['/about', '/lonely'])
    expect(
      rootDetails(model, clusters, tree).hubs.items.find((h) => h.id === 'm:shell')?.side,
    ).toBe('2 parts')
  })

  it('gives an area its parts by how connected they are, and what they have in common', () => {
    const d = areaDetails(model, clusters, tree, 'module:events')
    expect(d.parts.items.map((p) => p.name)).not.toContain('Events')
    expect(d.common[0]).toMatch(/^2 parts: tables and blocks|^\d parts?:/)
  })
})

describe('field kinds', () => {
  it('sorts the field types into the kinds a reader names, and counts them', () => {
    expect(
      ['text', 'richText', 'checkbox', 'relationship', 'blocks', 'json'].map(fieldKind),
    ).toEqual(['text', 'text', 'yes-no', 'link', 'list', 'other'])
    expect(kindCounts([{ kind: 'text' }, { kind: 'text' }, { kind: 'date' }])).toEqual([
      expect.objectContaining({ key: 'text', count: 2 }),
      expect.objectContaining({ key: 'date', count: 1 }),
    ])
  })
})
