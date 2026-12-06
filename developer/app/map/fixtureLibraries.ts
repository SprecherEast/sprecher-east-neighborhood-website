import { edge, FIXTURE_GRAPH, group, node } from './fixture'
import type { MapGraph } from './types'

const lib = (id: string) =>
  node(`library:${id}`, 'library', id, 'group:libraries', {
    group: 'external',
    path: 'package.json',
    facts: [{ label: 'Version', value: '^1.0.0' }],
  })
const category = (key: string, name: string) =>
  node(`group:libraries/${key}`, 'group', name, 'group:libraries', {
    group: 'external',
    path: 'scripts/architecture/purposes.mjs',
  })
const uses = (from: string, to: string) => edge(from, `library:${to}`, 'uses', 'libraries')

/**
 * The map's fixture with the External systems and libraries group: one Libraries area holding three library
 * categories, and the libraries the fixture's areas use. Three areas use a library (Events, News and the site-wide
 * screens): `react` is used by all three and `next` by two, more than half, so both are the foundation; `react-dom`
 * and `zod` are used by one. Full-stack framework holds only `next`, so all it holds is in the foundation. `payload`
 * is used by all three too, but its family is kept in the adapter layers, so it is never the foundation.
 */
export const LIBRARY_GRAPH: MapGraph = {
  ...FIXTURE_GRAPH,
  layers: [
    ...FIXTURE_GRAPH.layers,
    { key: 'libraries', label: 'Libraries', what: 'Which part uses which library.' },
  ],
  nodes: [
    ...FIXTURE_GRAPH.nodes,
    group('external', 'External systems and libraries', 'What we did not write.', 5),
    node('group:libraries', 'group', 'Libraries', 'group:libraries', { group: 'external' }),
    category('framework', 'UI Framework'),
    category('fullstack', 'Full-stack framework'),
    category('validation', 'Validation'),
    category('cms', 'CMS'),
    lib('react'),
    lib('react-dom'),
    lib('next'),
    lib('zod'),
    { ...lib('payload'), adapterOnly: true },
  ],
  edges: [
    ...FIXTURE_GRAPH.edges,
    edge('site:s', 'architecture-group:external', 'contains', 'structure'),
    edge('architecture-group:external', 'group:libraries', 'contains', 'structure'),
    edge('group:libraries', 'group:libraries/framework', 'contains', 'structure'),
    edge('group:libraries', 'group:libraries/fullstack', 'contains', 'structure'),
    edge('group:libraries', 'group:libraries/validation', 'contains', 'structure'),
    edge('group:libraries/framework', 'library:react', 'contains', 'structure'),
    edge('group:libraries/framework', 'library:react-dom', 'contains', 'structure'),
    edge('group:libraries/fullstack', 'library:next', 'contains', 'structure'),
    edge('group:libraries/validation', 'library:zod', 'contains', 'structure'),
    edge('group:libraries/cms', 'library:payload', 'contains', 'structure'),
    edge('group:libraries', 'group:libraries/cms', 'contains', 'structure'),
    uses('screen:/events', 'react'),
    uses('collection:posts', 'react'),
    uses('screen:/lonely', 'react'),
    uses('screen:/events', 'next'),
    uses('collection:posts', 'next'),
    uses('collection:posts', 'react-dom'),
    uses('collection:events', 'zod'),
    uses('screen:/events', 'payload'),
    uses('collection:posts', 'payload'),
    uses('screen:/lonely', 'payload'),
  ],
}
