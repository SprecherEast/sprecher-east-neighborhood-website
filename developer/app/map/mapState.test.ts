import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { collapseAllNodes, defaultLayers, reveal, soloModules } from './mapState'
import { buildModel } from './model'

const model = buildModel(FIXTURE_GRAPH)
const at = (id: string) => indexIn(model, id)

describe('map state helpers', () => {
  it('opens with the tree and the common relationship layers the graph has', () => {
    expect([...defaultLayers(model)].sort()).toEqual(['code', 'data', 'structure'])
  })

  it('solo hides every module but the one asked for', () => {
    expect([...soloModules(model, 'module:news')]).toEqual(['module:events'])
  })

  it('collapse all folds everything below the first level, and nothing at it', () => {
    const folded = collapseAllNodes(model)
    expect(folded.has(at('module:events'))).toBe(true)
    expect(folded.has(at('site:s'))).toBe(false)
    expect(folded.has(at('collection:events'))).toBe(false)
  })

  it('reveal opens the folds above a node and switches its module on', () => {
    const result = reveal(
      model,
      at('collection:events'),
      new Set([at('module:events')]),
      new Set(['module:events']),
    )
    expect(result.collapsed.size).toBe(0)
    expect(result.hiddenModules.size).toBe(0)
  })

  it('reveal gives back the same sets when the node is already drawn', () => {
    const collapsed = new Set<number>()
    const hidden = new Set<string>()
    const result = reveal(model, at('collection:events'), collapsed, hidden)
    expect(result.collapsed).toBe(collapsed)
    expect(result.hiddenModules).toBe(hidden)
  })
})
