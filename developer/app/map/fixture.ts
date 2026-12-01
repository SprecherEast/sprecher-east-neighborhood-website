import type { MapGraph } from './types'

/**
 * A small graph in the scanner's shape (scripts/knowledge-map/graph.mjs) for the map's tests: a site,
 * two modules with children, one shared group, and relationships on three layers.
 */
export const FIXTURE_GRAPH: MapGraph = {
  version: 1,
  repository: { owner: 'Owner', name: 'repo' },
  layers: [
    { key: 'structure', label: 'Structure', what: 'What contains what.' },
    { key: 'data', label: 'Data model', what: 'Fields that point at content types.' },
    { key: 'code', label: 'Code dependencies', what: 'Which part builds on which.' },
  ],
  nodeTypes: {
    site: { group: 'product', what: 'The site.' },
    module: { group: 'product', what: 'A module.' },
    collection: { group: 'product', what: 'A content type.' },
    screen: { group: 'product', what: 'A page.' },
  },
  edgeTypes: {
    contains: { what: 'folders', layers: ['structure'] },
    references: { what: 'A field points at another type.', layers: ['data'] },
    uses: { what: 'builds on', layers: ['code'] },
  },
  nodes: [
    node('site:s', 'site', 'Sprecher East', ''),
    node('module:events', 'module', 'Events', 'module:events', { aliases: ['calendar'] }),
    node('module:news', 'module', 'News', 'module:news'),
    node('collection:events', 'collection', 'events', 'module:events', {
      summary: 'Things happening.',
      fields: [
        { name: 'venue', type: 'relationship', required: true, detail: '→ venues', notes: [] },
      ],
    }),
    node('collection:venues', 'collection', 'venues', 'module:events'),
    node('collection:posts', 'collection', 'posts', 'module:news'),
    node('screen:/events', 'screen', '/events', 'module:events', {
      path: 'src/app/events/page.tsx',
    }),
    node('screen:/lonely', 'screen', '/lonely', ''),
  ],
  edges: [
    edge('site:s', 'module:events', 'contains', 'structure'),
    edge('site:s', 'module:news', 'contains', 'structure'),
    edge('module:events', 'collection:events', 'contains', 'structure'),
    edge('module:events', 'collection:venues', 'contains', 'structure'),
    edge('module:events', 'screen:/events', 'contains', 'structure'),
    edge('module:news', 'collection:posts', 'contains', 'structure'),
    edge('site:s', 'screen:/lonely', 'contains', 'structure'),
    edge('collection:events', 'collection:venues', 'references', 'data'),
    edge('collection:posts', 'collection:events', 'references', 'data'),
    edge('screen:/events', 'collection:events', 'uses', 'code'),
  ],
  gaps: [],
}

function node(
  id: string,
  type: string,
  name: string,
  module: string,
  extra: Partial<MapGraph['nodes'][number]> = {},
): MapGraph['nodes'][number] {
  return {
    id,
    type,
    name,
    summary: '',
    path: `src/${name}.md`,
    module,
    aliases: [],
    fields: [],
    facts: [],
    watchOuts: [],
    links: [],
    ...extra,
  }
}

function edge(from: string, to: string, type: string, layer: string): MapGraph['edges'][number] {
  return { from, to, type, layer, count: 1, via: [] }
}

/** The index of a node in a model, for tests: a missing id is a test mistake, so it throws. */
export function indexIn(model: { index: Map<string, number> }, id: string): number {
  const at = model.index.get(id)
  if (at === undefined) throw new Error(`No node ${id} in the model`)
  return at
}
