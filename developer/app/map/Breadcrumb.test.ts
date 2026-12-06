import { describe, expect, it } from 'vitest'

import { BREADCRUMB_MAX_WIDTH, crumbs } from './Breadcrumb'
import { CONTROLS_REACH, DETAILS_REACH, PANEL_GAP } from './panelFrame'
import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { LIBRARY_GRAPH } from './fixtureLibraries'
import { FOUNDATION_ID, FOUNDATION_LABEL } from './foundation'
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

describe('the floating breadcrumb', () => {
  it('is never wider than the page less the wider side panel’s reach on each side', () => {
    expect(BREADCRUMB_MAX_WIDTH).toBe(
      `calc(100% - ${2 * Math.max(CONTROLS_REACH, DETAILS_REACH)}px)`,
    )
    // at 1280, centred, it ends before the details panel begins
    const width = 1280 - 2 * Math.max(CONTROLS_REACH, DETAILS_REACH)
    expect(640 + width / 2).toBeLessThanOrEqual(1280 - DETAILS_REACH + PANEL_GAP)
  })
})

describe('crumbs to a node that is no part', () => {
  const model = buildModel(LIBRARY_GRAPH)
  const clusters = buildClusters(model)
  const tree = buildHierarchy(model, clusters)
  const at = (picked: string) =>
    crumbs({ model, clusters, tree, selected: -1, picked, open: new Set() })

  it('leads to the foundation through its group', () => {
    expect(at(FOUNDATION_ID).map((s) => s.label)).toEqual([
      'Sprecher East',
      'External systems and libraries',
      FOUNDATION_LABEL,
    ])
  })

  it('leads to a folded group through the area it sits in', () => {
    expect(at('f:c:module:events|screen').map((s) => s.label)).toEqual([
      'Sprecher East',
      'Business areas',
      'Events',
    ])
  })
})
