import type { MapGraph } from './types'

/** The group each area of the fixture sits in, so a part takes its area's group unless it says otherwise. */
const GROUP_OF_AREA: Record<string, string> = {
  'module:events': 'business',
  'module:news': 'business',
  'group:decisions': 'governance',
  'site:s': 'shell',
  'group:guidelines': 'governance',
}

/**
 * A small graph in the scanner's shape (scripts/knowledge-map/graph.mjs) for the map's tests: a site,
 * three architecture groups (listed in the scanner's order, by id, not the model's), two modules with children,
 * the site-wide screens (the App shell's one area, which the map folds into it), two governance areas of documents,
 * and relationships on three layers.
 */
export const FIXTURE_GRAPH: MapGraph = {
  version: 2,
  repository: { owner: 'Owner', name: 'repo' },
  layers: [
    { key: 'structure', label: 'Structure', what: 'What contains what.' },
    { key: 'data', label: 'Data model', what: 'Fields that point at content types.' },
    { key: 'code', label: 'Code dependencies', what: 'Which part builds on which.' },
  ],
  nodeTypes: {
    site: { group: 'product', what: 'The site.' },
    'architecture-group': { group: 'product', what: 'A group of the architecture.' },
    group: { group: 'how-we-work', what: 'A folder of documents.' },
    decision: { group: 'how-we-work', what: 'A decision record.' },
    guideline: { group: 'how-we-work', what: 'A guideline.' },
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
    node('site:s', 'site', 'Sprecher East', '', { group: '' }),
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
    node('screen:/lonely', 'screen', '/lonely', 'site:s'),
    group('business', 'Business areas', 'What the site does for neighbors.', 0),
    group('governance', 'Governance', 'What we have agreed.', 6),
    group('shell', 'App shell', 'Routes and the composition roots.', 1),
    node('group:decisions', 'group', 'Decision records', 'group:decisions'),
    node('decision:0001', 'decision', 'First decision', 'group:decisions'),
    // added last, so the parts above keep their places: no level of the drill-down has a single child
    node('decision:0002', 'decision', 'Second decision', 'group:decisions'),
    node('collection:authors', 'collection', 'authors', 'module:news'),
    node('screen:/about', 'screen', '/about', 'site:s'),
    node('group:guidelines', 'group', 'Guidelines', 'group:guidelines'),
    node('guideline:a', 'guideline', 'Writing', 'group:guidelines'),
    node('guideline:b', 'guideline', 'Testing', 'group:guidelines'),
  ],
  edges: [
    edge('site:s', 'architecture-group:business', 'contains', 'structure'),
    edge('site:s', 'architecture-group:governance', 'contains', 'structure'),
    edge('site:s', 'architecture-group:shell', 'contains', 'structure'),
    edge('architecture-group:business', 'module:events', 'contains', 'structure'),
    edge('architecture-group:business', 'module:news', 'contains', 'structure'),
    edge('architecture-group:governance', 'group:decisions', 'contains', 'structure'),
    edge('group:decisions', 'decision:0001', 'contains', 'structure'),
    edge('module:events', 'collection:events', 'contains', 'structure'),
    edge('module:events', 'collection:venues', 'contains', 'structure'),
    edge('module:events', 'screen:/events', 'contains', 'structure'),
    edge('module:news', 'collection:posts', 'contains', 'structure'),
    edge('architecture-group:shell', 'screen:/lonely', 'contains', 'structure'),
    edge('group:decisions', 'decision:0002', 'contains', 'structure'),
    edge('module:news', 'collection:authors', 'contains', 'structure'),
    edge('architecture-group:shell', 'screen:/about', 'contains', 'structure'),
    edge('architecture-group:governance', 'group:guidelines', 'contains', 'structure'),
    edge('group:guidelines', 'guideline:a', 'contains', 'structure'),
    edge('group:guidelines', 'guideline:b', 'contains', 'structure'),
    edge('collection:events', 'collection:venues', 'references', 'data'),
    edge('collection:posts', 'collection:events', 'references', 'data'),
    edge('screen:/events', 'collection:events', 'uses', 'code'),
  ],
  gaps: [],
}

export function node(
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
    group: GROUP_OF_AREA[module] ?? '',
    aliases: [],
    fields: [],
    facts: [],
    watchOuts: [],
    links: [],
    ...extra,
  }
}

/** A group node, with its `rank` in the architecture model as the scanner writes it. */
export function group(
  key: string,
  name: string,
  summary: string,
  rank: number,
): MapGraph['nodes'][number] {
  return node(`architecture-group:${key}`, 'architecture-group', name, '', {
    summary,
    group: key,
    rank,
  })
}

export function edge(
  from: string,
  to: string,
  type: string,
  layer: string,
): MapGraph['edges'][number] {
  return { from, to, type, layer, count: 1, via: [] }
}

/** The index of a node in a model, for tests: a missing id is a test mistake, so it throws. */
export function indexIn(model: { index: Map<string, number> }, id: string): number {
  const at = model.index.get(id)
  if (at === undefined) throw new Error(`No node ${id} in the model`)
  return at
}
