// Dependency rules between layers inside an area (record 2.2).

import { rule } from './rule.mjs'
import { ADDRESS_FILE } from './vocabulary.mjs'

export const LAYERS_RULES = [
  rule(
    'L1',
    'domain/ imports only its own files, the kernel and listed pure libraries',
    'baselined',
    'domain/',
    'frameworks, Node built-ins, type-only framework imports',
    'import',
    {
      replacement:
        'Accept and list node:crypto, or a small hashing port; framework types come from our own types',
      items: [7],
    },
  ),
  rule(
    'L2',
    'domain/ holds no Payload vocabulary (query arguments, collection slugs, stored relation shapes)',
    'new',
    'domain/',
    'Payload vocabulary',
    'text',
    {
      replacement: 'Queries move to data/ behind a port; mirror types become mapped types',
      items: [6],
    },
  ),
  rule(
    'L3',
    'application/ imports only domain/, the kernel and the framework-free entry of platform/service; no Next.js, React, Payload, generated types, other platform folder or framework adapter (platform/service/next)',
    'baselined',
    'application/',
    'Next.js, React, Payload, generated types, other platform folders, the framework adapters',
    'import',
    {
      replacement:
        'Draft flag passed in; a background-task port; per-request memo applied in server.ts; pure parts move to the kernel',
      items: [8, 9, 10, 11, 13],
    },
  ),
  rule(
    'L4',
    'application/ reaches storage only through a port declared in domain/, never by importing data/',
    'baselined',
    'application/',
    'data/',
    'import',
    {
      replacement:
        "Storage ports in domain/, bound in the area's server.ts; data/ implements the port",
      items: [12, 14, 15],
    },
  ),
  rule(
    'L5',
    'data/ imports only domain/, the kernel, the Payload adapter kit and Payload; no application/, cms/ or ui/',
    'enforced',
    'data/',
    'application/, cms/, ui/',
    'import',
  ),
  rule(
    'L6',
    'data/ imports no Next.js or React, nor a framework adapter (platform/service/next), which only the entry files bind',
    'baselined',
    'data/',
    'Next.js, React, the framework adapters',
    'import',
    {
      replacement: 'A separate request-and-cache adapter',
      items: [19],
    },
  ),
  rule(
    'L7',
    'cms/ imports only domain/, the kernel, platform services except their framework adapters (platform/service/next) and Payload; cms.ts, which binds them, may also import application/ and data/adapter.ts',
    'new',
    'cms/',
    'everything else',
    'import',
    {
      partly: true,
      replacement:
        'Hooks announce through the Content changed port; a Next.js adapter at the app edge refreshes the pages',
      items: [20],
    },
  ),
  rule(
    'L8',
    "A hook, endpoint or MCP tool in cms/ holds no flow of its own: it reads its input, calls a use case or a domain rule through the area's flows port, which cms.ts binds, and returns",
    'new',
    'cms/',
    'Payload operations',
    'text',
    {
      replacement:
        'Hooks, endpoints and tools become thin; flows become use cases; storage moves to data/',
      items: [18],
    },
  ),
  rule(
    'L9',
    'ui/ imports domain/, application/ (server components only), its own actions.ts, the kernel, the design system and the rich-text renderer; never cms/',
    'enforced',
    'ui/',
    'cms/',
    'import',
  ),
  rule(
    'L10',
    'ui/ imports no data/, no Payload or plugin types, no Payload adapter kit, no framework adapter (platform/service/next); client code imports no application/ either',
    'baselined',
    'ui/',
    'data/, Payload and plugin types, the Payload adapter kit, the framework adapters; application/ from client code',
    'import',
    {
      replacement:
        'Read through the port; our own form types and a mapper; admin address passed as a prop',
      items: [15, 16, 17],
    },
  ),
  rule(
    'L11',
    `index.ts exports from domain/ and the area's address file (${ADDRESS_FILE}), which holds the area's page addresses and imports nothing`,
    'enforced',
    'index.ts',
    `anything but domain/ and ${ADDRESS_FILE}`,
    'import',
  ),
  rule(
    'L12',
    "The entry files reach data/ only through use cases: server.ts binds and exports use cases and screens, cms.ts binds the hooks' flows, actions.ts calls a use case; none imports any raw data/ function. They may import one data/ file, data/adapter.ts, to bind it: it exports only the area's adapter, a constant typed by its port type in domain/ports.ts, never a query or a re-export",
    'baselined',
    'server.ts, actions.ts, cms.ts',
    'raw data/ functions',
    'import',
    {
      replacement: 'The read port, bound in server.ts; still no pass-through use-case file',
      items: [14],
    },
  ),
  rule(
    'L13',
    'actions.ts validates input and calls a use case; no ui/, no cms/',
    'enforced',
    'actions.ts',
    'ui/, cms/',
    'import',
  ),
]
