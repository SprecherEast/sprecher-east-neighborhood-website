import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { hoverHints } from './hoverHints'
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
  it('tells a group how many are inside and how to open and close it', () => {
    const hints = hoverHints(model, node(clusterId('module:events')))
    expect(hints[0]).toMatch(/^\d+ parts? inside$/)
    expect(hints).toContain('Click to open, double-click to close')
    expect(hoverHints(model, node('root'))[0]).toMatch(/domains? inside$/)
  })

  it("counts a part's links and users, and only what it has", () => {
    const hints = hoverHints(model, node(partId(indexIn(model, 'collection:events'))))
    expect(hints.some((h) => /^\d+ links?$/.test(h))).toBe(true)
    expect(hints.some((h) => /^\d+ users?$/.test(h))).toBe(true)
    expect(hints.every((h) => !h.startsWith('0 '))).toBe(true)
    expect(hints).not.toContain('Click to open, double-click to close')
  })
})
