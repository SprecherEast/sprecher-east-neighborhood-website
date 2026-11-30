import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { collapseAllNodes } from './mapState'
import { buildModel, visibility } from './model'
import {
  descendantCounts,
  framedBounds,
  importanceRadius,
  nearestLinked,
  liftEdges,
  linkedTo,
  visibleVocabulary,
} from './overview'

const model = buildModel(FIXTURE_GRAPH)
const at = (id: string) => indexIn(model, id)
const allLayers = new Set(['structure', 'data', 'code'])
const everything = visibility(model, { collapsed: new Set(), hiddenModules: new Set() })
const folded = visibility(model, { collapsed: collapseAllNodes(model), hiddenModules: new Set() })

describe('descendantCounts', () => {
  it('counts every part inside a node, at any depth', () => {
    const counts = descendantCounts(model)
    expect(counts[at('site:s')]).toBe(7)
    expect(counts[at('module:events')]).toBe(3)
    expect(counts[at('collection:events')]).toBe(0)
  })
})

describe('liftEdges', () => {
  it('draws each relationship between its own ends when everything is open', () => {
    const lifted = liftEdges(model, everything, allLayers)
    expect(lifted.filter((e) => e.layer !== 'structure')).toHaveLength(3)
    expect(lifted.filter((e) => e.layer === 'structure')).toHaveLength(7)
  })

  it('carries a relationship from a folded part up to the group that holds it', () => {
    const lifted = liftEdges(model, folded, allLayers)
    const between = lifted.filter((e) => e.layer === 'data')
    // posts → events becomes News → Events; events → venues stays inside Events and is dropped
    expect(between).toEqual([
      expect.objectContaining({ from: at('module:news'), to: at('module:events'), count: 1 }),
    ])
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
    const shown = visibility(m, { collapsed: collapseAllNodes(m), hiddenModules: new Set() })
    const data = liftEdges(m, shown, allLayers).filter((e) => e.layer === 'data')
    expect(data).toHaveLength(1)
    expect(data[0].count).toBe(3)
  })

  it('leaves out the layers that are switched off and the structure lines into hidden parts', () => {
    const lifted = liftEdges(model, folded, new Set(['structure']))
    expect(lifted.every((e) => e.layer === 'structure')).toBe(true)
    expect(lifted.every((e) => folded[e.from] && folded[e.to])).toBe(true)
  })
})

describe('linkedTo', () => {
  it('lists the drawn parts a node is joined to by the lines on screen', () => {
    const lifted = liftEdges(model, folded, allLayers)
    expect(linkedTo(lifted, at('module:news')).sort()).toEqual(
      [at('site:s'), at('module:events')].sort(),
    )
  })
})

describe('visibleVocabulary', () => {
  it('counts only the node types and relationship layers on screen', () => {
    const lifted = liftEdges(model, folded, allLayers)
    const vocabulary = visibleVocabulary(model, folded, lifted)
    expect([...vocabulary.types]).toEqual([
      ['module', 2],
      ['screen', 1],
      ['site', 1],
    ])
    expect(vocabulary.layers.get('data')).toBe(1)
    expect(vocabulary.layers.get('structure')).toBe(3)
    // the one code relationship sits inside Events, so it is not on screen while Events is folded
    expect(vocabulary.layers.has('code')).toBe(false)
  })
})

describe('importanceRadius', () => {
  it('keeps an ordinary part at its type size', () => {
    expect(importanceRadius(9, 0)).toBe(9)
  })

  it('grows with what a node holds, and never past twice its size', () => {
    expect(importanceRadius(20, 10)).toBeGreaterThan(importanceRadius(20, 3))
    expect(importanceRadius(20, 3)).toBeGreaterThan(20)
    expect(importanceRadius(20, 100000)).toBe(40)
  })
})

describe('nearestLinked and framedBounds', () => {
  const points = {
    x: Float64Array.from(model.nodes, (_, i) => i * 10),
    y: new Float64Array(model.nodes.length),
  }

  it('picks the linked parts nearest the node, nearest first', () => {
    const lifted = liftEdges(model, everything, allLayers)
    const near = nearestLinked(lifted, everything, points, at('collection:events'), 2)
    expect(near).toHaveLength(2)
    const d = (i: number) => Math.abs(points.x[i] - points.x[at('collection:events')])
    expect(d(near[0])).toBeLessThanOrEqual(d(near[1]))
  })

  it('widens the box by the biggest node, with room for a name below', () => {
    const radii = new Float64Array(model.nodes.length).fill(5)
    const b = framedBounds(points, everything, radii, [at('site:s'), at('module:news')])
    expect(b.minX).toBe(-17)
    expect(b.maxY - b.minY).toBe(17 * 2 + 18)
  })
})
