import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel, visibility } from './model'

const model = buildModel(FIXTURE_GRAPH)
const at = (id: string) => indexIn(model, id)

describe('buildModel', () => {
  it('finds each node by id and keeps the graph order', () => {
    expect(model.nodes.map((n) => n.id)).toEqual(FIXTURE_GRAPH.nodes.map((n) => n.id))
    expect(at('module:news')).toBe(2)
  })

  it('reads the tree from the contains relationships', () => {
    expect(model.parent[at('site:s')]).toBe(-1)
    expect(model.parent[at('collection:events')]).toBe(at('module:events'))
    expect(model.depth[at('collection:events')]).toBe(3)
    expect(model.children[at('module:events')].sort()).toEqual(
      [at('collection:events'), at('collection:venues'), at('screen:/events')].sort(),
    )
  })

  it('keeps the other relationships, with indexes, and lists them by node', () => {
    const refs = model.edges.filter((e) => e.layer === 'data')
    expect(refs).toHaveLength(2)
    expect(model.incident[at('collection:events')]).toHaveLength(4)
  })

  it('lists the modules that have nodes, named by the module node, with counts', () => {
    expect(model.modules).toEqual([
      { key: 'group:decisions', label: 'Decision records', count: 3 },
      { key: 'module:events', label: 'Events', count: 4 },
      { key: 'group:guidelines', label: 'Guidelines', count: 3 },
      { key: 'module:news', label: 'News', count: 3 },
      { key: 'site:s', label: 'Sprecher East', count: 2 },
    ])
  })

  it('drops a relationship whose end is not a node instead of failing', () => {
    const broken = buildModel({
      ...FIXTURE_GRAPH,
      edges: [
        ...FIXTURE_GRAPH.edges,
        { from: 'site:s', to: 'nope', type: 'uses', layer: 'code', count: 1, via: [] },
      ],
    })
    expect(broken.edges).toHaveLength(FIXTURE_GRAPH.edges.length)
    expect(broken.edges.every((e) => e.to >= 0)).toBe(true)
  })

  it('keeps the target ports and the lines still to build, for the To build layer, and adds the two layers', () => {
    const port = { ...FIXTURE_GRAPH.nodes[2], id: 'port:storage:news', type: 'port' }
    const line = { from: 'site:s', to: 'module:news', type: 'uses', layer: 'code', count: 1 }
    const withTargets = buildModel({
      ...FIXTURE_GRAPH,
      nodes: [...FIXTURE_GRAPH.nodes, port],
      edges: [
        ...FIXTURE_GRAPH.edges,
        { ...line, via: [], status: 'to-build' },
        { ...line, via: ['x'], status: 'allowed' },
        {
          from: 'module:news',
          to: 'port:storage:news',
          type: 'contains',
          layer: 'code',
          count: 1,
          via: [],
        },
      ],
    })
    expect(withTargets.nodes.map((n) => n.id)).toEqual([
      ...FIXTURE_GRAPH.nodes.map((n) => n.id),
      'port:storage:news',
    ])
    expect(withTargets.edges.filter((e) => e.status === 'to-build')).toHaveLength(1)
    expect(withTargets.edges).toHaveLength(FIXTURE_GRAPH.edges.length + 3)
    expect(withTargets.graph.layers.map((l) => l.key).slice(-2)).toEqual(['to-remove', 'to-build'])
  })
})

describe('visibility', () => {
  const none = { collapsed: new Set<number>(), hiddenModules: new Set<string>() }

  it('shows everything by default', () => {
    expect(visibility(model, none).every(Boolean)).toBe(true)
  })

  it('hides the descendants of a collapsed node but not the node', () => {
    const v = visibility(model, { ...none, collapsed: new Set([at('module:events')]) })
    expect(v[at('module:events')]).toBe(true)
    expect(v[at('collection:events')]).toBe(false)
    expect(v[at('module:news')]).toBe(true)
  })

  it('hides a module’s nodes, and never the roots that belong to no module', () => {
    const v = visibility(model, { ...none, hiddenModules: new Set(['module:events']) })
    expect(v[at('module:events')]).toBe(false)
    expect(v[at('screen:/events')]).toBe(false)
    expect(v[at('site:s')]).toBe(true)
    expect(v[at('screen:/lonely')]).toBe(true)
    expect(v[at('collection:posts')]).toBe(true)
  })
})
