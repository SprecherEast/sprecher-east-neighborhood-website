import fs from 'node:fs'

import { describe, expect, it } from 'vitest'

import { vocabulary } from '../vocabulary.mjs'
import { buildPageData, effectiveModule, labelOf } from './readGraph.mjs'
import { EDGE_LOOKS, NODE_LOOKS, edgeLook, nodeLook } from './style.mjs'
import { TEST_GRAPH, TEST_HISTORY, TEST_SNAPSHOT } from './testGraph.mjs'

const BUILT = '2026-11-29T20:00:00.000Z'
const build = (extra = {}) =>
  buildPageData({
    graph: TEST_GRAPH,
    builtAt: BUILT,
    buildCommand: 'npm run knowledge:page',
    ...extra,
  })
const byId = (data) => new Map(data.nodes.map((n) => [n.id, n]))

describe('the page data reader (#1463)', () => {
  it('turns "contains" relationships into each node\'s parent, so the page draws the tree itself', () => {
    const data = build()
    const nodes = byId(data)
    expect(nodes.get('screen:/events').parent).toBe('module:events')
    expect(nodes.get('module:events').parent).toBe('site:x')
    expect(nodes.get('site:x').parent).toBeUndefined()
    expect(data.edges.some((e) => e.type === 'contains')).toBe(false)
  })

  it('keeps every other relationship, with its type, layer, count and the fields it came through', () => {
    const data = build()
    expect(data.edges).toHaveLength(3)
    expect(data.edges.find((e) => e.type === 'references')).toEqual({
      s: 'collection:events',
      t: 'collection:places',
      type: 'references',
      layer: 'data',
      count: 1,
      via: ['venue'],
    })
  })

  it('lists one switch per layer the scanner found, with its counts and its relationship types', () => {
    const { layers } = build().meta
    expect(layers.map((l) => l.key)).toEqual(['structure', 'code', 'data', 'docs'])
    expect(layers.find((l) => l.key === 'structure')).toMatchObject({
      label: 'Structure',
      count: 11,
      types: ['contains'],
      on: true,
    })
    expect(layers.find((l) => l.key === 'code')).toMatchObject({
      count: 1,
      types: ['uses'],
      on: false,
    })
  })

  it('gives each node its module, and a module switch for each, counting what is in it', () => {
    const data = build()
    const { modules } = data.meta
    expect(modules.map((m) => m.key)).toEqual([
      'module:events',
      'module:news',
      'platform-area:ui',
      'group:how-we-work',
    ])
    expect(modules.find((m) => m.key === 'module:events')).toMatchObject({
      label: 'Events',
      kind: 'module',
      count: 5,
    })
    // a heading that holds a module's nodes belongs to that module, so hiding the module hides it too
    expect(byId(data).get('group:how-we-work').module).toBe('group:how-we-work')
    // the site root belongs to no module and is never hidden
    expect(byId(data).get('site:x').module).toBe('')
  })

  it('works out the module of a node without one from the module key that is its own id', () => {
    expect(effectiveModule({ id: 'group:a', module: '' }, new Set(['group:a']))).toBe('group:a')
    expect(effectiveModule({ id: 'check:x', module: '' }, new Set())).toBe('')
    expect(effectiveModule({ id: 'a', module: 'module:b' }, new Set())).toBe('module:b')
  })

  it('shortens a business rule to a plain label and keeps the full text as its summary', () => {
    const rule = byId(build()).get('business-rule:events#1')
    expect(rule.label.length).toBeLessThanOrEqual(80)
    expect(rule.label.startsWith('A cancelled event stays listed:')).toBe(true)
    expect(rule.label).not.toMatch(/[*`]/)
    expect(labelOf({ type: 'screen', name: '/events' })).toBe('/events')
  })

  it('gives every node type present and every relationship type present its own look, and names each', () => {
    const { nodeTypes, edgeTypes } = build().meta
    expect(Object.keys(nodeTypes).sort()).toEqual(
      [
        'site',
        'module',
        'platform-area',
        'screen',
        'collection',
        'note',
        'group',
        'business-rule',
        'mystery',
      ].sort(),
    )
    expect(nodeTypes.screen).toMatchObject({
      label: 'Screen',
      shape: 'circle',
      group: 'product',
      count: 1,
    })
    expect(nodeTypes.mystery.shape).toBeTruthy() // a type nobody has styled gets a fallback look
    expect(edgeTypes.uses).toMatchObject({ out: 'uses', in: 'used by', layers: ['code'] })
    expect(edgeTypes.contains.count).toBe(11)
  })

  it('adds the last change of each node and the commits, as node positions, when the history was read', () => {
    const data = build({ history: TEST_HISTORY })
    const nodes = byId(data)
    expect(nodes.get('module:events').change).toEqual({
      sha: 'bbbbbbb2',
      date: '2026-11-28T10:00:00-06:00',
      subject: 'events: list cancelled events',
    })
    expect(nodes.get('screen:/events').change).toBeUndefined()
    const { history } = data.meta
    expect(history.available).toBe(true)
    expect(history.commits[0].subject).toBe('events: list cancelled events')
    expect(history.commits[0].nodes.map((i) => data.nodes[i].id)).toEqual([
      'collection:events',
      'module:events',
    ])
  })

  it('says so when there is no history or no issue snapshot, and still builds', () => {
    const data = build({
      history: { available: false, reason: 'no history to read', nodes: {}, commits: [] },
      snapshot: null,
    })
    expect(data.meta.history).toMatchObject({
      available: false,
      reason: 'no history to read',
      commits: [],
    })
    expect(data.meta.snapshot).toMatchObject({ available: false })
    expect(build().meta.history.available).toBe(false)
  })

  it('adds the open tasks of each node, as of the snapshot date', () => {
    const data = build({ snapshot: TEST_SNAPSHOT })
    expect(byId(data).get('module:events').tasks).toEqual([
      { number: 12, title: 'Recurring events', url: TEST_SNAPSHOT.nodes['module:events'][0].url },
    ])
    expect(data.meta.snapshot).toEqual({ available: true, date: '2026-11-29', issues: 2 })
  })

  it('records what the page was built from, and when, for the footer and the help text', () => {
    const { meta } = build()
    expect(meta).toMatchObject({
      builtAt: BUILT,
      buildCommand: 'npm run knowledge:page',
      repo: {
        owner: 'SprecherEast',
        name: 'sprecher-east-neighborhood-website',
        url: 'https://github.com/SprecherEast/sprecher-east-neighborhood-website',
        branch: 'main',
      },
      stats: { nodes: 12, relationships: 14 },
    })
  })

  it('leaves empty fields out, so the page carries only what a panel shows', () => {
    const node = byId(build()).get('screen:/events')
    expect(node).not.toHaveProperty('aliases')
    expect(node).not.toHaveProperty('fields')
    expect(byId(build()).get('collection:events').fields).toHaveLength(2)
  })

  it('refuses a graph whose relationship points at a node that is not there', () => {
    const graph = {
      ...TEST_GRAPH,
      edges: [
        ...TEST_GRAPH.edges,
        { from: 'a', to: 'b', type: 'uses', layer: 'code', count: 1, via: [] },
      ],
    }
    expect(() => buildPageData({ graph, builtAt: BUILT, buildCommand: 'x' })).toThrow(
      /points at a node that is not in the graph/,
    )
  })
})

describe('the look of each type (#1463)', () => {
  const SCHEMA = JSON.parse(fs.readFileSync('docs/knowledge/note-schema.json', 'utf8'))
  const { nodeTypes, edgeTypes } = vocabulary(SCHEMA)

  it('has a look for every node type and every relationship type the scanner can find', () => {
    for (const type of Object.keys(nodeTypes))
      expect(NODE_LOOKS, `node type ${type}`).toHaveProperty(type)
    for (const type of Object.keys(edgeTypes))
      expect(EDGE_LOOKS, `relationship type ${type}`).toHaveProperty(type)
  })

  it('never gives two node types the same shape and colour, or two relationship types the same line and colour', () => {
    const nodeKeys = Object.keys(NODE_LOOKS).map((t) => `${nodeLook(t).shape}/${nodeLook(t).color}`)
    expect(new Set(nodeKeys).size).toBe(nodeKeys.length)
    const edgeKeys = Object.keys(EDGE_LOOKS).map(
      (t) => `${edgeLook(t).color}/${edgeLook(t).dash.join(',')}`,
    )
    expect(new Set(edgeKeys).size).toBe(edgeKeys.length)
  })

  it('gives a type nobody styled a stable fallback look', () => {
    expect(nodeLook('brand-new')).toEqual(nodeLook('brand-new'))
    expect(edgeLook('brand-new').color).toMatch(/^#/)
  })
})
