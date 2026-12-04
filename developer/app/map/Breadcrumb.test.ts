import { describe, expect, it } from 'vitest'

import { crumbs } from './Breadcrumb'
import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'

/** The fixture with a note named like its area, "Events", besides the area's own node. */
function withAreaNote() {
  const note = {
    ...FIXTURE_GRAPH.nodes[1],
    id: 'note:events',
    type: 'note',
    name: 'Events',
    module: 'module:events',
    aliases: [],
  }
  const contains = { type: 'contains', layer: 'structure', count: 1, via: [] }
  const model = buildModel({
    ...FIXTURE_GRAPH,
    nodes: [...FIXTURE_GRAPH.nodes, note],
    edges: [...FIXTURE_GRAPH.edges, { from: 'module:events', to: 'note:events', ...contains }],
  })
  const clusters = buildClusters(model)
  return { model, clusters, tree: buildHierarchy(model, clusters) }
}

describe('crumbs', () => {
  it('names a part called like its area with its kind, as the map does, so the last two steps differ', () => {
    const map = withAreaNote()
    const steps = crumbs({
      ...map,
      selected: indexIn(map.model, 'note:events'),
      picked: null,
      open: new Set<string>(),
    })
    expect(steps.map((s) => s.label).slice(-2)).toEqual(['Events', 'Events (note)'])
  })
})
