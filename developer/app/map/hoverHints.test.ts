import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { CARD_MAX_WIDTH, cardPlacement, hoverHints, hoverKind, hoverSummary } from './hoverHints'
import { buildModel } from './model'
import { buildView, clusterId, partId } from './view'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const tree = buildHierarchy(model, clusters)
const view = buildView(model, clusters, tree, {
  rootOpen: true,
  modulesOpen: new Set(['site', 'tools']),
  open: new Set(['module:events']),
  hidden: new Set(),
  layersOn: new Set(['structure', 'data', 'code']),
  reveal: { endpoints: 'all', tables: 'all' },
})
const node = (id: string) => {
  const found = view.nodes.find((n) => n.id === id)
  if (!found) throw new Error(`${id} is not drawn`)
  return found
}

describe('hoverHints', () => {
  it('tells a closed group how many are inside and how to open it, an open one how to collapse it', () => {
    const closed = hoverHints(model, { ...node(clusterId('module:events')), collapsed: true })
    expect(closed).toHaveLength(2)
    expect(closed[0]).toMatch(/^\d+ parts? inside$/)
    expect(closed[1]).toBe('click to open')
    const open = hoverHints(model, { ...node(clusterId('module:events')), collapsed: false })
    expect(open[1]).toBe('double-click to collapse')
    expect(hoverHints(model, node('root'))[0]).toMatch(/domains? inside$/)
  })

  it('counts a part’s links, fields and watch-outs, and only what it has', () => {
    const hints = hoverHints(model, node(partId(indexIn(model, 'collection:events'))))
    expect(hints.some((h) => /^\d+ links?$/.test(h))).toBe(true)
    expect(hints.every((h) => !h.startsWith('0 '))).toBe(true)
    expect(hints.some((h) => /users?$/.test(h))).toBe(false)
    expect(hints).not.toContain('click to open')
  })
})

describe('hoverSummary', () => {
  it('keeps up to 170 characters and cuts a longer one to 168 and an ellipsis', () => {
    expect(hoverSummary('x'.repeat(170))).toBe('x'.repeat(170))
    expect(hoverSummary('x'.repeat(171))).toBe(`${'x'.repeat(168)}…`)
  })
})

describe('hoverKind', () => {
  it('names the kind and the domain, "Kind · domain"', () => {
    expect(hoverKind(node('root'), 'Site')).toBe('Centre')
    expect(hoverKind(node(clusterId('module:events')), 'Site features')).toBe(
      'Area · Site features',
    )
    expect(hoverKind(node(partId(indexIn(model, 'collection:events'))), 'Site features')).toBe(
      'table · Site features',
    )
  })
})

describe('cardPlacement', () => {
  const view = { width: 1000, height: 800 }

  it('sits 18 px right of the pointer, its top 14 px below it', () => {
    expect(cardPlacement({ x: 100, y: 100 }, view)).toEqual({ left: 118, top: 114 })
  })

  it('flips to the left of the pointer where it would run off the right edge', () => {
    expect(cardPlacement({ x: 900, y: 100 }, view)).toEqual({ right: 118, top: 114 })
  })

  it('keeps its top at least 140 px above the bottom', () => {
    expect(cardPlacement({ x: 100, y: 790 }, view).top).toBe(660)
  })

  it('is at most 320 px wide', () => {
    expect(CARD_MAX_WIDTH).toBe(320)
  })
})
