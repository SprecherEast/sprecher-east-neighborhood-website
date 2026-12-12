import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy, domainsToAreas } from './domains'
import { edge, node } from './fixture'
import { LIBRARY_GRAPH } from './fixtureLibraries'
import { FOUNDATION_ID } from './foundation'
import { buildLayerIndex, measure } from './layers'
import { countLayerLines } from './mapState'
import { buildModel } from './model'
import { REVEAL_NONE } from './reveal'
import type { MapFinding, MapGraph } from './types'
import { buildView, endId, type ViewInput } from './view'

const finding = (over: Partial<MapFinding>): MapFinding => ({
  rule: 'L3',
  mark: 'P',
  file: 'src/modules/events/application/a.ts',
  target: 'react',
  detail: 'import',
  location: 'src/modules/events/application/a.ts imports react',
  quickFix: false,
  group: 'business',
  area: 'events',
  replacement: 'a port',
  resolvedBy: [],
  ...over,
})

/**
 * The library fixture with the two layers: Events' screen imports react against a rule (a line to remove, to the
 * foundation), its collection imports zod against one too (a quick fix), and News has a port to build with a planned
 * use from its posts.
 */
const GRAPH: MapGraph = {
  ...LIBRARY_GRAPH,
  nodes: [
    ...LIBRARY_GRAPH.nodes,
    node('port:storage:news', 'port', 'Storage port', 'module:news', {
      facts: [{ label: 'Status', value: 'To build' }],
    }),
  ],
  edges: [
    ...LIBRARY_GRAPH.edges.map((e) =>
      e.from === 'screen:/events' && e.to === 'library:react'
        ? {
            ...e,
            status: 'to-remove',
            rules: ['L3'],
            files: ['src/modules/events/application/a.ts'],
          }
        : e.from === 'collection:events' && e.to === 'library:zod'
          ? { ...e, status: 'to-remove', rules: ['L1'], files: ['src/modules/events/domain/b.ts'] }
          : e,
    ),
    edge('module:news', 'port:storage:news', 'contains', 'structure'),
    { ...edge('collection:posts', 'port:storage:news', 'uses', 'code'), status: 'to-build' },
  ],
  findings: [
    finding({}),
    finding({
      rule: 'L1',
      file: 'src/modules/events/domain/b.ts',
      target: 'zod',
      location: 'src/modules/events/domain/b.ts imports zod',
      quickFix: true,
    }),
    finding({
      rule: 'L4',
      target: 'src/modules/events/data/x.ts',
      location: 'src/modules/events/application/a.ts imports src/modules/events/data/x.ts',
    }),
  ],
  targets: [
    {
      id: 'port:storage:news',
      key: 'storage',
      name: 'Storage port',
      area: 'news',
      group: 'business',
      file: 'src/modules/news/domain/ports.ts',
      exists: false,
      replaces: [],
      findings: 0,
      locations: 0,
      rules: {},
    },
  ],
}
const model = buildModel(GRAPH)
const clusters = buildClusters(model)
const tree = buildHierarchy(model, clusters)
const index = buildLayerIndex(model, clusters, tree)
const external = tree.domains.find((d) => d.clusters.includes('group:libraries'))?.key ?? ''
const view = (layers: string[], open: string[] = []) =>
  buildView(model, clusters, tree, {
    rootOpen: true,
    modulesOpen: new Set([...domainsToAreas(tree), external]),
    open: new Set(open),
    hidden: new Set(),
    layersOn: new Set(['structure', 'code', 'libraries', ...layers]),
    reveal: REVEAL_NONE,
    layers: index,
  } satisfies ViewInput)
const ends = (v: ReturnType<typeof view>, layer: string) =>
  v.links.filter((l) => l.layer === layer).map((l) => `${endId(l.source)}>${endId(l.target)}`)

describe('the layers’ numbers', () => {
  it('counts violations, distinct locations, files, rules and quick fixes as the scanner gives them', () => {
    expect(measure(GRAPH.findings ?? [], GRAPH.targets ?? [])).toEqual({
      violations: 3,
      locations: 3,
      files: 2,
      rules: 3,
      quickFixes: 1,
      ports: 1,
      portsExisting: 0,
    })
  })

  it('rolls a finding up by its own group and area, never by its file', () => {
    expect(index.countsOf('m:business').violations).toBe(3)
    expect(index.countsOf('c:module:events').violations).toBe(3)
    expect(index.countsOf('c:module:news').ports).toBe(1)
  })

  it('counts each layer’s lines for its switch: a line to remove on its own layer and on To remove', () => {
    const counts = countLayerLines(model)
    expect(counts.get('to-remove')).toBe(2)
    expect(counts.get('to-build')).toBe(1)
  })
})

describe('the layers on the map', () => {
  it('draws no line to remove or to build while their switches are off, and no port', () => {
    const v = view([], ['module:news'])
    expect(ends(v, 'to-remove')).toEqual([])
    expect(ends(v, 'to-build')).toEqual([])
    expect(v.nodes.some((n) => n.type === 'port')).toBe(false)
  })

  it('draws a violation to the foundation in red, though no allowed line to it is drawn', () => {
    const v = view(['to-remove'])
    const lines = v.links.filter(
      (l) => !l.tree && [endId(l.source), endId(l.target)].includes(FOUNDATION_ID),
    )
    expect(lines.map((l) => l.layer)).toEqual(['to-remove'])
    expect(lines[0].edges).toHaveLength(1)
  })

  it('puts a badge of its violations on an area and its group while To remove is on', () => {
    const v = view(['to-remove'])
    expect(v.nodes.find((n) => n.id === 'c:module:events')?.removes).toBe(3)
    expect(v.nodes.find((n) => n.id === 'm:business')?.removes).toBe(3)
    expect(view([]).nodes.some((n) => n.removes)).toBe(false)
  })

  it('shows an open area’s ports and its planned lines while To build is on, the port dashed', () => {
    const v = view(['to-build'], ['module:news'])
    const port = v.nodes.find((n) => n.type === 'port')
    expect(port?.planned).toBe(true)
    expect(v.links.find((l) => l.layer === 'to-build')?.kind).toBe('uses')
    expect(v.nodes.find((n) => n.id === 'c:module:news')?.builds).toBe(1)
  })
})
