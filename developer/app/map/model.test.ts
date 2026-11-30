import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel, neighboursOf, visibility } from './model'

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
    expect(model.depth[at('collection:events')]).toBe(2)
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
      { key: 'module:events', label: 'Events', count: 4 },
      { key: 'module:news', label: 'News', count: 2 },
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

describe('neighboursOf', () => {
  it('lists the tree neighbours and those on layers that are on', () => {
    const on = new Set(['data'])
    const names = neighboursOf(model, at('collection:events'), on).map((i) => model.nodes[i].id)
    expect(names.sort()).toEqual(['collection:posts', 'collection:venues', 'module:events'])
  })
  it('leaves out a layer that is off, and what is not drawn', () => {
    expect(
      neighboursOf(model, at('collection:events'), new Set()).map((i) => model.nodes[i].id),
    ).toEqual(['module:events'])
    const shown = model.nodes.map((_, i) => i !== at('module:events'))
    expect(neighboursOf(model, at('collection:events'), new Set(), shown)).toEqual([])
  })
})
