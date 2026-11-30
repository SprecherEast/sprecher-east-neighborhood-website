import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { shortestPath } from './path'
import { routeFocus } from './routeFocus'
import { buildView, partId } from './view'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const at = (id: string) => indexIn(model, id)

describe('routeFocus', () => {
  it('lights the parts a traced path passes through and the lines between them', () => {
    const open = new Set(['module:events'])
    const view = buildView(model, clusters, {
      open,
      hidden: new Set(),
      layersOn: new Set(['structure', 'data', 'code']),
    })
    const route = shortestPath(model, at('screen:/events'), at('collection:venues'))
    if (!route) throw new Error('the fixture has a path from /events to venues')
    const focus = routeFocus(clusters, view.links, route, open)
    expect(focus.nodes.has(partId(at('collection:venues')))).toBe(true)
    expect(focus.links.size).toBeGreaterThanOrEqual(route.edges.length)
  })
})
