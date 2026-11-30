import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import {
  buildView,
  carryPositions,
  clusterId,
  clusterRadius,
  endId,
  partId,
  partRadius,
  type ViewNode,
} from './view'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const at = (id: string) => indexIn(model, id)
const all = new Set(['structure', 'data', 'code'])
const none = new Set<string>()
const ids = (nodes: { id: string }[]) => nodes.map((n) => n.id).sort()
const lines = (links: ReturnType<typeof buildView>['links']) =>
  links.map((l) => `${endId(l.source)}>${endId(l.target)}:${l.layer}:${l.count}`).sort()

describe('buildView', () => {
  it('marks the part that heads a group in an open area as its hub, never the area’s own part', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      edges: FIXTURE_GRAPH.edges.map((e) =>
        e.to === 'collection:venues' ? { ...e, from: 'collection:events' } : e,
      ),
    }
    const m = buildModel(graph)
    const view = buildView(m, buildClusters(m), {
      open: new Set(['module:events']),
      hidden: none,
      layersOn: all,
    })
    const hubs = view.nodes.filter((n) => n.hub).map((n) => n.label)
    expect(hubs).toEqual(['events'])
  })

  it('opens on one node per cluster, sized by how many parts it holds', () => {
    const view = buildView(model, clusters, { open: none, hidden: none, layersOn: all })
    expect(ids(view.nodes)).toEqual(
      [clusterId('module:events'), clusterId('module:news'), clusterId('other')].sort(),
    )
    const events = view.nodes.find((n) => n.id === clusterId('module:events'))
    expect(events?.size).toBe(4)
    expect(events?.radius).toBe(clusterRadius(4))
  })

  it('carries relationships to the clusters and shows how they depend on each other, without the folder tree', () => {
    const view = buildView(model, clusters, { open: none, hidden: none, layersOn: all })
    expect(lines(view.links)).toEqual(['c:module:news>c:module:events:data:1'])
  })

  it('shows an open cluster part by part, with the lines inside it and to the clusters around it', () => {
    const view = buildView(model, clusters, {
      open: new Set(['module:events']),
      hidden: none,
      layersOn: all,
    })
    expect(view.nodes.some((n) => n.id === partId(at('collection:venues')))).toBe(true)
    expect(lines(view.links)).toEqual(
      [
        `${partId(at('collection:events'))}>${partId(at('collection:venues'))}:data:1`,
        `${partId(at('screen:/events'))}>${partId(at('collection:events'))}:code:1`,
        `c:module:news>${partId(at('collection:events'))}:data:1`,
        `${partId(at('module:events'))}>${partId(at('collection:events'))}:structure:1`,
        `${partId(at('module:events'))}>${partId(at('collection:venues'))}:structure:1`,
        `${partId(at('module:events'))}>${partId(at('screen:/events'))}:structure:1`,
      ].sort(),
    )
    const part = view.nodes.find((n) => n.id === partId(at('collection:events')))
    expect(part?.radius).toBe(partRadius(model.incident[at('collection:events')].length))
  })

  it('adds up the relationships one line stands for', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      edges: [
        ...FIXTURE_GRAPH.edges,
        {
          from: 'collection:posts',
          to: 'collection:venues',
          type: 'references',
          layer: 'data',
          count: 2,
          via: [],
        },
      ],
    }
    const m = buildModel(graph)
    const view = buildView(m, buildClusters(m), { open: none, hidden: none, layersOn: all })
    expect(lines(view.links)).toEqual(['c:module:news>c:module:events:data:3'])
  })

  it('leaves out the clusters and layers that are switched off', () => {
    const view = buildView(model, clusters, {
      open: none,
      hidden: new Set(['module:news']),
      layersOn: new Set(['structure']),
    })
    expect(view.nodes.some((n) => n.cluster === 'module:news')).toBe(false)
    expect(view.links).toEqual([])
  })
})

describe('carryPositions', () => {
  const node = (id: string, cluster: string, part: number, x?: number): ViewNode => ({
    id,
    part,
    cluster,
    group: cluster,
    label: id,
    kind: 'data',
    tone: 0,
    size: 1,
    radius: 10,
    x,
    y: x,
    z: 0,
  })

  it('keeps a node where it was, with its pin', () => {
    const before = { ...node('a', 'k', 1, 40), fx: 40, fy: 40 }
    const next = [node('a', 'k', 1)]
    carryPositions(new Map([['a', before]]), next)
    expect(next[0]).toMatchObject({ x: 40, y: 40, fx: 40, fy: 40 })
  })

  it('starts the parts of a cluster just opened around where the cluster stood', () => {
    const cluster = node(clusterId('k'), 'k', -1, 100)
    const next = [node('p1', 'k', 1), node('p2', 'k', 2)]
    carryPositions(new Map([[cluster.id, cluster]]), next)
    for (const part of next)
      expect(Math.hypot((part.x ?? 0) - 100, (part.y ?? 0) - 100)).toBeLessThanOrEqual(10)
    expect(next[0].x).not.toBe(next[1].x)
  })

  it('starts a cluster just closed in the middle of its parts', () => {
    const previous = new Map([
      ['p1', node('p1', 'k', 1, 0)],
      ['p2', node('p2', 'k', 2, 20)],
    ])
    const next = [node(clusterId('k'), 'k', -1)]
    carryPositions(previous, next)
    expect(next[0]).toMatchObject({ x: 10, y: 10 })
  })
})
