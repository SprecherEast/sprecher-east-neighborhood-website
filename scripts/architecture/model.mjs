// The architecture model, written once: groups, areas, layers, package families, the rules
// between them, and `classify(path)`. The source is decision record 0026
// (docs/architecture/decisions/0026-architecture-model.md): table 1.6 is the classification,
// section 2 the rules, section 4 the names. Nothing imports this file yet; the lint config and the
// map scanner will (phase one, later issues).

import { isBuiltin } from 'node:module'

/** The eight groups (record 1.2). `key` is what `classify` returns. */
export const GROUPS = [
  {
    key: 'business',
    name: 'Business areas',
    purpose: 'What the site does for neighbors: nine bounded contexts',
  },
  {
    key: 'shell',
    name: 'App shell',
    purpose: 'Routes and the two composition roots, where areas are joined',
  },
  {
    key: 'kernel',
    name: 'Shared kernel',
    purpose: 'Small pure types and helpers every area shares, including the shared content base',
  },
  { key: 'design', name: 'Design system', purpose: 'The UI kit and the theme' },
  {
    key: 'services',
    name: 'Platform services',
    purpose: 'Our adapters to the CMS and to outside services',
  },
  {
    key: 'external',
    name: 'External systems and libraries',
    purpose: 'What we do not own: Payload, Next.js, React, SQLite, npm packages, outside services',
  },
  {
    key: 'governance',
    name: 'Governance',
    purpose: 'What we have agreed: decision records, guidelines, agent rules',
  },
  {
    key: 'delivery',
    name: 'Delivery',
    purpose:
      'Who does the work and how it ships: agent skills, AI agents, role guides, process documents, CI workflows, scheduled tasks',
  },
]

/** The nine business areas (record 1.3). `folder` is the name under `src/modules/`. */
export const AREAS = [
  { folder: 'events', name: 'Events', subdomain: 'core' },
  { folder: 'news', name: 'News', subdomain: 'core' },
  { folder: 'agents', name: 'AI agent access', subdomain: 'core' },
  { folder: 'site', name: 'Site pages', subdomain: 'supporting' },
  { folder: 'directory', name: 'Directory', subdomain: 'supporting' },
  { folder: 'contact', name: 'Contact forms', subdomain: 'supporting' },
  { folder: 'roadmap', name: 'Roadmap', subdomain: 'supporting' },
  { folder: 'accounts', name: 'Accounts', subdomain: 'generic' },
  { folder: 'verification', name: 'Email verification', subdomain: 'generic' },
]

/** The layers inside an area and its entry files (record 1.4). `folder` is what `classify` returns. */
export const LAYERS = [
  { folder: 'domain/', name: 'Domain rules', role: 'core' },
  { folder: 'use-cases/', name: 'Use cases', role: 'core' },
  { folder: 'data/', name: 'Data access', role: 'adapter' },
  { folder: 'cms/', name: 'CMS schema', role: 'adapter' },
  { folder: 'ui/', name: 'Screens', role: 'adapter' },
  { folder: 'index.ts', name: 'Entry: contract', role: 'core' },
  { folder: 'server.ts', name: 'Entry: composition', role: 'wiring' },
  { folder: 'actions.ts', name: 'Entry: server actions', role: 'adapter' },
  { folder: 'cms.ts', name: 'Entry: CMS registration', role: 'adapter' },
]

/** Package families (record 3.3, step 1). The first family whose `match` accepts an import wins. */
export const PACKAGE_FAMILIES = [
  {
    key: 'payload',
    name: 'Payload',
    match: (s) => /^(payload|@payloadcms\/|@payload-config|lexical|@lexical\/)/.test(s),
  },
  { key: 'nextjs', name: 'Next.js', match: (s) => /^(next|server-only)(\/|$)/.test(s) },
  { key: 'react', name: 'React', match: (s) => /^react(-dom)?(\/|$)/.test(s) },
  { key: 'pure', name: 'Listed pure libraries', match: (s) => /^zod(\/|$)/.test(s) },
  {
    key: 'ui-library',
    name: 'UI libraries',
    match: (s) =>
      /^(@radix-ui\/|class-variance-authority|clsx|tailwind-merge|lucide-react|react-hook-form)/.test(
        s,
      ),
  },
  { key: 'node', name: 'Node built-ins', match: (s) => isBuiltin(s) },
  { key: 'other', name: 'Other packages', match: () => true },
]

/** The family of an import specifier such as `@payloadcms/ui` or `next/cache`. */
export function packageFamily(specifier) {
  return PACKAGE_FAMILIES.find((family) => family.match(specifier)).key
}

const areaFolders = AREAS.map((area) => area.folder).join('|')

// One row per classification row of record 1.6 (the `src/app` row is narrowed to files directly in
// the folder, so `src/app/(payload)/` has one group). `area` and `layer` are read from the path.
// Rows must not overlap: the tests count the rows that match each tracked path.
const platformArea = (m) => m[1] ?? null
const prefixArea = (m) => m[1]
const ROWS = [
  {
    key: 'business-areas',
    group: 'business',
    test: new RegExp(`^src/modules/(?:[^/]+|(${areaFolders})/(.*))$`),
    area: (m) => m[1] ?? null,
    layer: (m) => layerOf(m[2]),
  },
  { key: 'app-routes', group: 'shell', test: /^src\/app\/\(frontend\)\// },
  { key: 'app-files', group: 'shell', test: /^src\/app\/[^/]+$/ },
  { key: 'payload-config', group: 'shell', test: /^src\/payload\.config\.[^/]+$/ },
  {
    key: 'proxy-env',
    group: 'shell',
    test: /^src\/(proxy\.[^/]+|redirects\.[^/]+|environment\.d\.ts)$/,
  },
  { key: 'seed', group: 'shell', test: /^src\/endpoints\/seed\// },
  {
    key: 'build-config',
    group: 'shell',
    test: /^(next\.config\.js|redirects\.js|tailwind\.config\.mjs|postcss\.config\.[^/]+)$/,
  },
  { key: 'public', group: 'shell', test: /^public\// },

  { key: 'kernel', group: 'kernel', test: /^src\/platform\/(lib)\//, area: platformArea },

  { key: 'ui-kit', group: 'design', test: /^src\/platform\/(ui)\//, area: platformArea },
  {
    key: 'theme',
    group: 'design',
    test: /^(?:src\/platform\/(theme)\/|src\/themes\/)/,
    area: (m) => m[1] ?? 'themes',
  },
  { key: 'design-values', group: 'design', test: /^src\/(cssVariables|imageQualities)\.js$/ },

  {
    key: 'platform-services',
    group: 'services',
    test: /^src\/platform\/(payload|richtext|email|turnstile|seo|analytics|service)\//,
    area: platformArea,
  },
  { key: 'platform-index', group: 'services', test: /^src\/platform\/[^/]+$/ },
  { key: 'payload-routes', group: 'services', test: /^src\/app\/\(payload\)\// },
  { key: 'generated', group: 'services', test: /^src\/(migrations\/|payload-types\.ts$)/ },

  {
    key: 'architecture-guidelines',
    group: 'governance',
    test: /^(docs\/(architecture|guidelines))\//,
    area: prefixArea,
  },
  {
    key: 'agent-rules',
    group: 'governance',
    test: /^(AGENTS\.md|CLAUDE\.md|GEMINI\.md|CONTRIBUTING\.md)$/,
  },
  {
    key: 'agent-rules-folder',
    group: 'governance',
    test: /^(\.claude\/rules)\//,
    area: prefixArea,
  },
  {
    key: 'other-docs',
    group: 'governance',
    test: /^docs\/(?!architecture\/|guidelines\/|roles\/|process\/)(?:([^/]+)\/)?.*$/,
    area: (m) => (m[1] ? `docs/${m[1]}` : null),
  },

  {
    key: 'skills',
    group: 'delivery',
    test: /^(\.agents\/skills|\.claude\/skills)\//,
    area: prefixArea,
  },
  { key: 'ai-agents', group: 'delivery', test: /^(\.claude\/agents)\//, area: prefixArea },
  { key: 'role-guides', group: 'delivery', test: /^(docs\/roles)\//, area: prefixArea },
  {
    key: 'process',
    group: 'delivery',
    test: /^(docs\/process)\/|^HANDOFF\.md$/,
    area: (m) => m[1] ?? null,
  },
  {
    key: 'ci-hooks',
    group: 'delivery',
    test: /^(\.github|\.husky|\.claude\/hooks)\//,
    area: prefixArea,
  },
  { key: 'scripts', group: 'delivery', test: /^(scripts)\//, area: prefixArea },
  {
    key: 'ops',
    group: 'delivery',
    test: /^(?:(ops)\/|ecosystem\.config\.cjs$)/,
    area: (m) => m[1] ?? null,
  },
  {
    key: 'tests',
    group: 'delivery',
    test: /^(?:(e2e|\.storybook)\/|playwright\.config\.ts$|vitest\.[^/]+$)/,
    area: (m) => m[1] ?? null,
  },
  { key: 'developer-site', group: 'delivery', test: /^(developer)\//, area: prefixArea },
  { key: 'intelligence', group: 'delivery', test: /^(intelligence)\//, area: prefixArea },
  {
    key: 'tooling-config',
    group: 'delivery',
    test: /^(eslint[^/]*\.mjs|tsconfig\.json|package\.json|package-lock\.json|knip\.jsonc|lint-staged\.config\.mjs|components\.json|\.[^/]+)$/,
  },
  { key: 'tool-settings', group: 'delivery', test: /^\.claude\/(settings|launch)\.json$/ },

  // Empty in git; runtime data only. The one row with no group (record 1.6).
  { key: 'runtime-data', group: null, test: /^data\// },
]

function layerOf(rest) {
  if (!rest) return null
  const first = rest.split('/')[0]
  const layer = LAYERS.find((l) =>
    l.folder.endsWith('/') ? rest.startsWith(l.folder) : first === l.folder,
  )
  return layer ? layer.folder : null
}

/** Paths that are tracked on purpose with no group (record 1.6: `data/`). */
export const UNGROUPED_PATHS = ['data/.gitkeep']

/** Every row of table 1.6 that matches the path. A settled path matches exactly one. */
export function matchingRows(path) {
  return ROWS.filter((row) => row.test.test(path)).map((row) => row.key)
}

/** `{ group, area, layer }` for a repository-relative path; all null when no row matches. */
export function classify(path) {
  for (const row of ROWS) {
    const m = row.test.exec(path)
    if (m) {
      return {
        group: row.group,
        area: row.area?.(m) ?? null,
        layer: row.layer?.(m) ?? null,
      }
    }
  }
  return { group: null, area: null, layer: null }
}

// Dependency rules (record section 2). `status`: `enforced` = the lint config enforces it today;
// `new` = not yet, or only partly (`partly: true`). A new rule names its `replacement`: the target
// connection a violation turns into (record 3.3, step 5), with the numbers of the 3.1 items it
// belongs to. `kind`: `import` (value and type-only imports), `text` (read from the file's text),
// `data` (read from the data model and collection names).
const rule = (id, title, status, from, to, kind, extra = {}) => ({
  id,
  title,
  status,
  from,
  to,
  kind,
  replacement: null,
  ...extra,
})

export const RULES = [
  // 2.1 Between groups
  rule(
    'G1',
    'A business area never imports another business area',
    'enforced',
    'an area',
    'another area',
    'import',
  ),
  rule(
    'G2',
    'Code outside an area imports it only through its entry files',
    'enforced',
    'code outside an area',
    'an area, except its entry files',
    'import',
  ),
  rule(
    'G3',
    'Kernel, design system and platform services import no business area and not the app shell',
    'enforced',
    'kernel, design system, platform services',
    'business areas, app shell',
    'import',
  ),
  rule(
    'G4',
    "Only `payload.config.ts` imports an area's `cms.ts`",
    'enforced',
    'any file but payload.config.ts',
    "an area's cms.ts",
    'import',
    { allowed: 'payload.config.ts' },
  ),
  rule(
    'G5',
    'The app shell runs no Payload itself',
    'enforced',
    'app shell',
    'Payload runtime',
    'import',
    { allowed: '2 routes: preview, seed' },
  ),
  rule(
    'G6',
    'The shared kernel imports only itself and listed pure libraries; type-only imports count',
    'new',
    'shared kernel',
    'anything but itself and zod',
    'import',
    {
      replacement:
        'Our own ImageRef and RichTextValue, our own slug helper; Payload-shaped helpers move to the Payload adapter kit, cn to the design system',
      items: [1, 2, 3, 4],
    },
  ),
  rule(
    'G7',
    'The design system imports the kernel and its own UI libraries; no Payload, generated types or platform services',
    'new',
    'design system',
    'Payload, generated types, platform services',
    'import',
    {
      replacement:
        'Admin bar and live preview move to the Payload adapter kit; Media takes ImageRef; the generated showcase registry moves out of the UI kit',
      items: [24, 25],
    },
  ),
  rule(
    'G8',
    'Among platform services, only the Payload adapter kit, the rich-text adapter and the email adapter import Payload packages',
    'new',
    'other platform services',
    'Payload packages',
    'import',
    {
      replacement:
        'Keep Payload inside the three adapters; already true, so turned on as an error at once',
      items: [],
    },
  ),
  rule(
    'G9',
    'Generated Payload types appear only in data/, cms/, the Payload adapter kit, the rich-text adapter, payload.config.ts and the seed; type-only imports count',
    'new',
    'everything else',
    '@/payload-types',
    'import',
    {
      replacement: 'Our own domain types and mappers in data/; the shell reads through the areas',
      items: [10, 26, 27, 28],
    },
  ),
  rule(
    'G10',
    'The app shell imports from platform services only through what they export for it, never the Payload adapter kit',
    'new',
    'app shell',
    'the Payload adapter kit',
    'import',
    {
      replacement: 'Pure parts move to the kernel; the shell reads through the areas',
      items: [28, 29],
    },
  ),

  // 2.2 Between layers inside an area
  rule(
    'L1',
    'domain/ imports only its own files, the kernel and listed pure libraries',
    'new',
    'domain/',
    'frameworks, Node built-ins, type-only framework imports',
    'import',
    {
      partly: true,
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
    'use-cases/ imports only domain/, the kernel and platform/service; no Next.js, React, Payload, generated types or other platform folder',
    'new',
    'use-cases/',
    'Next.js, React, Payload, generated types, other platform folders',
    'import',
    {
      partly: true,
      replacement:
        'Draft flag passed in; a background-task port; per-request memo applied in server.ts; pure parts move to the kernel',
      items: [8, 9, 10, 11, 13],
    },
  ),
  rule(
    'L4',
    'use-cases/ reaches storage only through a port declared in domain/, never by importing data/',
    'new',
    'use-cases/',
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
    'data/ imports only domain/, the kernel, the Payload adapter kit and Payload; no use-cases/, cms/ or ui/',
    'enforced',
    'data/',
    'use-cases/, cms/, ui/',
    'import',
  ),
  rule('L6', 'data/ imports no Next.js or React', 'new', 'data/', 'Next.js, React', 'import', {
    replacement: 'A separate request-and-cache adapter',
    items: [19],
  }),
  rule(
    'L7',
    'cms/ imports only domain/, the kernel, platform services and Payload',
    'enforced',
    'cms/',
    'everything else',
    'import',
  ),
  rule(
    'L8',
    'A hook, endpoint or MCP tool in cms/ holds no flow of its own: it reads its input, calls a use case or a domain rule, and returns',
    'new',
    'cms/',
    'Payload operations',
    'text',
    {
      replacement:
        'Hooks, endpoints and tools become thin; flows become use cases; storage moves to data/',
      items: [18, 20],
    },
  ),
  rule(
    'L9',
    'ui/ imports domain/, use-cases/, its own actions.ts, the kernel, the design system and the rich-text renderer; never cms/',
    'enforced',
    'ui/',
    'cms/',
    'import',
  ),
  rule(
    'L10',
    'ui/ imports no data/, no Payload or plugin types, no Payload adapter kit',
    'new',
    'ui/',
    'data/, Payload and plugin types, the Payload adapter kit',
    'import',
    {
      partly: true,
      replacement:
        'Read through the port; our own form types and a mapper; admin address passed as a prop',
      items: [15, 16, 17],
    },
  ),
  rule(
    'L11',
    'index.ts exports from domain/ only',
    'enforced',
    'index.ts',
    'anything but domain/',
    'import',
  ),
  rule(
    'L12',
    'server.ts binds and exports use cases and screens; it exports no raw data/ function',
    'new',
    'server.ts',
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

  // 2.3 Data rules
  rule(
    'D1',
    'Every content type has exactly one owner: an area, or the shared content base',
    'enforced',
    'a content type',
    'its owner',
    'data',
  ),
  rule(
    'D2',
    "A field that points at another area's content type is a declared data link: the owner lists it in its contract",
    'new',
    'a relation field',
    "another area's content type",
    'data',
    {
      replacement:
        "Consumer points at the owner's published contract (a reference type); categories point at the content base",
      items: [21],
    },
  ),
  rule(
    'D3',
    "An area's data/ and cms/ never query or write another area's content type, or the shared content base's tables other than through its port",
    'new',
    'data/, cms/',
    "another area's content type",
    'data',
    {
      replacement:
        "Categories read through the content base's port; users through Accounts's contract; Events and News expose suggestion intake",
      items: [22, 23],
    },
  ),
]
