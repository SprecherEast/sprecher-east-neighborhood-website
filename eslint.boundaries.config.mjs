// The architecture's dependency rules as lint (docs/architecture/README.md#dependency-rules).
// Errors since every area moved out of the template folders (#137).
import boundaries from 'eslint-plugin-boundaries'

import {
  ADAPTER_FILE,
  ADDRESS_FILE,
  ENTRY_FILE_NAMES,
  FRAMEWORK_ADAPTERS_FOLDER,
  GENERATED_TYPES_FILE,
  LAYER_FOLDER_NAMES,
  PAYLOAD_SITE_FOLDER,
  PAYLOAD_SITE_FOLDER_NAME,
  PAYLOAD_SOURCES,
  PLATFORM_SERVICES,
  BUILD_GUARDS,
} from './scripts/architecture/model.mjs'

// The names come from the architecture model (decision 0026), so the lint and the map agree.
const names = (list) => (list.length === 1 ? list[0] : `{${list.join(',')}}`)
// A module's entry files: the only files code outside the module may import (rule 2)
const ENTRY_FILES = `${names(ENTRY_FILE_NAMES)}.ts`
// A glob of some of the model's names; a name the model lacks fails loudly, not silently
export const pick = (all, wanted) => {
  const unknown = wanted.filter((name) => !all.includes(name))
  if (unknown.length > 0) throw new Error(`Not in the architecture model: ${unknown.join(', ')}`)
  return names(wanted)
}
const layers = (...folders) => `${pick(LAYER_FOLDER_NAMES, folders)}/**`
const entries = (...files) => `${pick(ENTRY_FILE_NAMES, files)}.ts`

// Runtime Payload: the framework, its packages and the config (rule 6). `import type` is fine.
// The packages and the `@payload-config` alias are one list in the model, so the lint reads the
// same definition of "Payload" as the map (the packages match as modules, the alias as a source).
const payload = (kind) => [
  { to: { module: { source: PAYLOAD_SOURCES } }, ...(kind && { dependency: { kind } }) },
  { dependency: { source: PAYLOAD_SOURCES, ...(kind && { kind }) } },
]
const PAYLOAD = payload('value')
// Type-only imports count too (G8, L1)
const PAYLOAD_AND_TYPES = payload()

// Chart libraries (#639, decision 0018): only an adapter folder draws with one; everything else
// draws through `Chart`, so a library can be swapped without touching a page.
const CHART_LIBRARIES = [
  { to: { module: { source: ['@visx/*', 'd3-*', 'recharts', 'echarts', '@nivo/*'] } } },
]

// Pages and routes that still query Payload themselves. Each leaves this list when its area moves
// to a module (#131 to #136; the preview route asks Accounts, #1859); any other file in src/app/
// that does it fails lint (#137).
const STILL_QUERYING_PAYLOAD = ['(frontend)/next/seed/route.ts'].map(
  (file) => `src/app/${file}`.replace(/[\\()[\]{}*?!+@]/g, '\\$&'), // escape glob characters
)

// Inside a module, what each part must not import from the same module (rules 1, 4 and 5).
// Entry files never import each other; inner folders import folders, not entry files.
const LAYER_LIMITS = [
  [
    layers('domain'),
    [layers('application', 'data', 'cms', 'ui'), ENTRY_FILES],
    'domain/ imports no other layer',
  ],
  [
    layers('application'),
    [layers('cms', 'ui'), ENTRY_FILES],
    'application/ imports no cms/, ui/ or entry file',
  ],
  [layers('data'), [layers('application', 'cms', 'ui'), ENTRY_FILES], 'data/ imports only domain/'],
  [
    layers('cms'),
    [layers('application', 'data', 'ui'), ENTRY_FILES],
    'cms/ imports only domain/ (no server-only code)',
  ],
  [
    layers('ui'),
    [layers('cms'), entries('index', 'server', 'cms')],
    'ui/ imports only domain/, application/ and actions.ts',
  ],
  // No ui/ file reads data/ (L10, below; the old breaks are in the baseline). Browser code (the
  // *.client files, headless use* hooks and the ui/api.ts browser clients) may not import a use case
  // either: this limit, not the `server-only` guard, keeps use cases out of the browser bundle
  // (owner, 2026-12-06, #1766); domain rules and types stay open to it
  [
    `${layers('ui')}/{*.client.{ts,tsx},use*.ts,api.ts}`,
    [layers('data', 'application')],
    'client code gets DTOs as props and never imports data/ or application/ (rule 5, L10)',
  ],
  [
    entries('index'),
    [layers('application', 'data', 'cms', 'ui'), entries('server', 'actions', 'cms')],
    'index.ts holds types and pure rules: domain/ only',
  ],
  [
    entries('server'),
    [layers('cms'), entries('index', 'actions', 'cms')],
    'server.ts exports domain/, application/, data/ reads and ui/ only',
  ],
  // cms.ts is Payload's composition root, as server.ts is Next.js's (the owner's decision of
  // 2026-12-12, #1809): it binds the hooks to use cases and the area's adapter; which data/ file it
  // may import is L12's, below
  [
    entries('cms'),
    [layers('ui'), entries('index', 'server', 'actions')],
    'cms.ts exports cms/ and domain/ and binds application/ and the adapter, never ui/',
  ],
  [
    entries('actions'),
    [layers('cms', 'ui'), entries('index', 'server', 'cms')],
    'actions.ts calls use cases, not ui/ or cms/',
  ],
]

// The Payload services are named in the model; every other service may not import Payload (G8)
const NOT_PAYLOAD_SERVICES = PLATFORM_SERVICES.filter((s) => !s.payload).map((s) => s.folder)
// The generated Payload types file, however it is imported (alias or relative path)
const GENERATED_TYPES = GENERATED_TYPES_FILE
// The shared kernel is platform/lib/. A test may import what it checks against (a test of the
// email layout reads the theme), but never Payload: that holds for every file in it (#1697).
const KERNEL_FILES = ['lib/!(*.test).{ts,tsx}', 'lib/*/**/!(*.test).{ts,tsx}']
const ALL_KERNEL_FILES = 'lib/**'

// Every area is held to the import rules of the model (#1820, decision 0026 §2.4). Today's breaks
// sit in the baseline, eslint-suppressions.json, which only shrinks; an area on its port
// (PORTED_AREAS, Events the pilot, #1777) has no entry there, so it has no exceptions (a test checks it).
// Tests, stories and testing/ are left out, as in the scan: a test may mock a framework.
const SOURCE = '!(*.test|*.spec|*.stories).{ts,tsx}'
const NOT_TESTS = (folders) => `${folders}/**/${SOURCE}`
const inArea = (fileInternalPath) => ({ element: { type: 'module', fileInternalPath } })
// The app shell's own files: src/app/ and the root files but payload.config.ts, the composition root
const APP_SOURCE = { element: { type: 'app', fileInternalPath: `**/${SOURCE}` } }
const ROOT_SOURCE = {
  file: { categories: 'root', path: 'src/!(payload.config|*.test|*.spec|*.stories).{ts,tsx,js}' },
}
// Packages and Node built-ins other than the listed pure libraries (the model's `pure` family) and
// the build guard, which only L3 counts (BUILD_GUARDS)
const NOT_PURE = (alsoGuard) => ({
  to: {
    module: {
      origin: ['external', 'core'],
      // A plain negated list: an extglob `!(a|b)` never matches a scoped name like `@scope/pkg`
      source: alsoGuard ? '!zod' : `!{zod,${BUILD_GUARDS.join(',')}}`,
    },
  },
})
const NEXT_AND_REACT = ['next', 'next/**', 'react', 'react/**', 'react-dom', 'react-dom/**']
// The Payload adapter kit (platform/payload/): only data/, cms/ and the config use it
const ADAPTER_KIT = { to: { element: { type: 'platform', fileInternalPath: 'payload/**' } } }
// ...and what the app shell may not import of it: all of it but the `site/` folder, G10's one
// listed exception (#1865), named in the model. The kit's top-level files, every folder not named
// like it, and every folder whose name only starts like it: micromatch's `!(site)` skips a segment
// that merely starts with `site` (`sitex/`, `siteMap/`), so `site?*` catches those back
const ADAPTER_KIT_BUT_SITE = {
  to: {
    element: {
      type: 'platform',
      fileInternalPath: [
        'payload/*',
        `payload/!(${PAYLOAD_SITE_FOLDER_NAME})/**`,
        `payload/${PAYLOAD_SITE_FOLDER_NAME}?*/**`,
      ],
    },
  },
}
// Platform services' framework adapters (#1837), the whole folder: only an area's entry files bind
// them, so a use case (L3), data/ (L6), cms/ (L7) and ui/ (L10) refuse them (#1909)
const FRAMEWORK_ADAPTERS = {
  to: {
    element: {
      type: 'platform',
      fileInternalPath: `${FRAMEWORK_ADAPTERS_FOLDER.replace(/^src\/platform\//, '')}**`,
    },
  },
}
const OWN = { relationship: { to: 'internal' } }
// Every data/ file but the adapter the entry files bind (ADAPTER_FILE, relative to the area): the
// same one file the scan exempts, so `data/adapter.tsx` is raw data like any other
const ADAPTER_NAME = ADAPTER_FILE.slice('data/'.length, -'.ts'.length)
export const RAW_DATA = [`data/!(${ADAPTER_NAME}).ts`, 'data/*.tsx', 'data/*/**']

const rule = (number) => `docs/architecture/README.md rule ${number}`

// What the developer pages (developer/, a second Next.js project, #1530) may not import of src/:
// an area's files other than index.ts and server.ts, the app shell, the seed, a root file (#2156)
const NOT_FOR_DEVELOPER = [
  {
    to: {
      element: { type: 'module', fileInternalPath: `!${entries('index', 'server')}` },
    },
  },
  { to: { element: { type: ['app', 'seed'] } } },
  { to: { file: { categories: 'root' } } },
]

export const boundariesConfig = {
  files: ['src/**/*.{ts,tsx}', 'developer/**/*.{ts,tsx}'],
  plugins: { boundaries },
  settings: {
    'boundaries/elements': [
      { type: 'app', pattern: 'src/app', partialMatch: false },
      { type: 'module', pattern: 'src/modules/*', partialMatch: false, capture: ['module'] },
      { type: 'platform', pattern: 'src/platform', partialMatch: false },
      // The one template folder that stays: seed data and its script. ESLint skips it (and the
      // generated migrations/ and app/(payload)/), so only its importers are checked.
      { type: 'seed', pattern: 'src/endpoints/seed', partialMatch: false },
      { type: 'developer', pattern: 'developer', partialMatch: false },
    ],
    'boundaries/files': [
      // Root files (payload.config.ts, proxy.ts) belong to no element; this makes them checked
      { pattern: 'src/*.{ts,js}', category: 'root' },
      { pattern: STILL_QUERYING_PAYLOAD, category: 'still-querying-payload' },
    ],
  },
  rules: {
    // A file outside every element above (a new top-level folder in src/) fails lint: give it a
    // home in app/, a module or platform/ instead
    'boundaries/no-unknown-files': 'error',
    'boundaries/dependencies': [
      'error',
      {
        // Only these policies apply
        default: 'allow',
        checkAllOrigins: true,
        checkUnknownLocals: true,
        checkInternals: true,
        policies: [
          {
            disallow: { to: { element: { type: 'module', fileInternalPath: `!${ENTRY_FILES}` } } },
            message: `Import a module only through its entry files (${rule(2)})`,
          },
          {
            from: { element: { type: 'app' } },
            disallow: { to: { element: { type: 'module', fileInternalPath: entries('cms') } } },
            message: `Only payload.config.ts imports a module's cms.ts (${rule(2)})`,
          },
          {
            from: { element: { type: ['module', 'platform'] } },
            disallow: { to: { element: { type: ['module', 'app'] } } },
            message: `No module imports another, and platform/ imports none: compose them in src/app/ or payload.config.ts (${rule(3)})`,
          },
          {
            from: { element: { type: ['module', 'platform'] } },
            disallow: { to: { element: { type: 'seed' } } },
            message: `Only src/app/ uses the seed (${rule(3)})`,
          },
          // A module's own files may import each other; the layer limits below narrow this
          { allow: { dependency: { relationship: { to: 'internal' } } } },
          ...LAYER_LIMITS.map(([from, to, why]) => ({
            from: { element: { type: 'module', fileInternalPath: from } },
            disallow: {
              to: { element: { type: 'module', fileInternalPath: to } },
              dependency: { relationship: { to: 'internal' } },
            },
            // A limit that names its own rule (the client one) doesn't get rule 1 added
            message: why.includes('(rule ') ? why : `${why} (${rule(1)})`,
          })),
          // The area's address file (L11, the owner's decision of 2026-12-13, #1981): ui/, data/,
          // cms/ and the entry files may import it and index.ts publish it; the core names no page
          // address, which L1 and L3 already say: neither lists the file among what it may import
          ...[
            ['domain', 'domain/ names no page address', 'L1'],
            ['application', 'A use case names no page address', 'L3'],
          ].map(([folder, why, id]) => ({
            from: { element: { type: 'module', fileInternalPath: layers(folder) } },
            disallow: {
              to: { element: { type: 'module', fileInternalPath: ADDRESS_FILE } },
              dependency: OWN,
            },
            message: `${why}: ${ADDRESS_FILE} is for ui/, data/, cms/ and the entry files, and code outside the area reads it through index.ts (${id})`,
          })),
          {
            from: [
              { element: { type: 'app' } },
              {
                element: {
                  type: 'module',
                  fileInternalPath: `!{${[layers('data'), layers('cms'), entries('cms')].join(',')}}`,
                },
              },
            ],
            disallow: PAYLOAD,
            message: `Runtime Payload only in a module's data/ or cms/ (${rule(6)})`,
          },
          { from: { file: { categories: 'still-querying-payload' } }, allow: PAYLOAD },
          {
            from: [
              { element: { type: ['app', 'module'] } },
              { element: { type: 'platform', fileInternalPath: '!ui/chart/adapters/**' } },
            ],
            disallow: CHART_LIBRARIES,
            message:
              'Chart libraries only inside src/platform/ui/chart/adapters/: draw with Chart from @/platform/ui/chart/Chart (#639)',
          },
          {
            from: { element: { type: 'module', fileInternalPath: layers('domain') } },
            // Payload by package and by alias (the alias resolves locally, so it is no module)
            disallow: [
              ...PAYLOAD_AND_TYPES,
              { to: { module: { source: ['next', 'react', 'react-dom'] } } },
            ],
            message: `The domain imports no framework, not even its types (${rule(1)}, L1)`,
          },
          // A hook announces through the Content changed port; the Next.js adapter at the app edge
          // refreshes the pages (#1765). Tests may still mock or spy on Next.js
          {
            from: {
              element: { type: 'module', fileInternalPath: `${layers('cms')}/!(*.test).{ts,tsx}` },
            },
            disallow: [
              { to: { module: { source: ['next', 'next/**', 'react', 'react-dom'] } } },
              FRAMEWORK_ADAPTERS,
            ],
            message:
              'cms/ imports no Next.js or React, nor the framework adapters of platform/service, which only the entry files bind: a hook announces what changed through the Content changed port (src/platform/lib/contentChanged.ts), and the adapter at the app edge refreshes the pages (L7)',
          },
          {
            from: { element: { type: 'module', fileInternalPath: layers('domain') } },
            disallow: { to: { file: { path: GENERATED_TYPES } } },
            message: `No generated Payload types in domain/: map them in data/ (${rule(1)}, L1, G9)`,
          },
          {
            from: {
              element: {
                type: 'platform',
                fileInternalPath: `{${NOT_PAYLOAD_SERVICES.join(',')}}/**`,
              },
            },
            disallow: PAYLOAD_AND_TYPES,
            message:
              'Among platform services only payload/, richtext/ and email/ import Payload packages (G8)',
          },
          {
            from: { element: { type: 'platform', fileInternalPath: KERNEL_FILES } },
            disallow: { to: { element: { type: ['module', 'app', 'seed'] } } },
            message: 'The shared kernel (platform/lib/) imports no area and not the app shell (G6)',
          },
          {
            from: { element: { type: 'platform', fileInternalPath: KERNEL_FILES } },
            disallow: { to: { element: { type: 'platform', fileInternalPath: '!lib/**' } } },
            message: 'The shared kernel (platform/lib/) imports no other platform folder (G6)',
          },
          {
            // Root files (payload.config.ts, proxy.ts, the generated types) belong to no element
            from: { element: { type: 'platform', fileInternalPath: KERNEL_FILES } },
            disallow: { to: { file: { categories: 'root' } } },
            message: 'The shared kernel (platform/lib/) imports no root file under src/ (G6)',
          },
          {
            // The kernel's testing/ helpers (store contracts) may use the test runner, as in the scan
            from: {
              element: {
                type: 'platform',
                fileInternalPath: [`lib/${SOURCE}`, `lib/!(testing)/**/${SOURCE}`],
              },
            },
            disallow: NOT_PURE(),
            message:
              'The shared kernel (platform/lib/) imports only itself and the listed pure libraries (zod): no other package or Node built-in (G6)',
          },
          // Last of the kernel's policies, so its message is the one shown for a Payload import
          {
            from: { element: { type: 'platform', fileInternalPath: ALL_KERNEL_FILES } },
            disallow: [...PAYLOAD_AND_TYPES, { to: { file: { path: GENERATED_TYPES } } }],
            message:
              'The shared kernel (platform/lib/) imports no Payload, its editor or the generated types, not even as types: the Payload adapter kit maps to its types (G6)',
          },
          {
            from: { element: { type: 'module', fileInternalPath: layers('domain') } },
            disallow: { to: { element: { type: 'platform', fileInternalPath: '!lib/**' } } },
            message: `The domain may use only platform/lib/ (${rule(1)}, L1)`,
          },
          // The import rules in every area (#1820). Today's breaks are in the baseline
          {
            from: inArea(NOT_TESTS(layers('domain'))),
            disallow: NOT_PURE(),
            message: `domain/ imports only its own files, the kernel and the listed pure libraries (zod): no other package or Node built-in (${rule(1)}, L1)`,
          },
          {
            from: inArea(NOT_TESTS(layers('application'))),
            disallow: [
              ...PAYLOAD_AND_TYPES,
              NOT_PURE(true),
              { to: { file: { path: GENERATED_TYPES } } },
              { to: { file: { categories: 'root' } } },
              { to: { element: { type: 'platform', fileInternalPath: '!{lib,service}/**' } } },
              FRAMEWORK_ADAPTERS,
            ],
            message:
              'A use case imports only domain/, the kernel and the framework-free entry of platform/service: the framework adapters (platform/service/next), draft mode and the server-only guard belong to server.ts or actions.ts (L3)',
          },
          {
            from: inArea(NOT_TESTS(layers('application'))),
            disallow: { to: { file: { path: GENERATED_TYPES } } },
            message:
              'A use case uses no generated Payload types: it works in the domain’s own types, which data/ maps to (L3, G9)',
          },
          {
            from: inArea(NOT_TESTS(layers('application'))),
            disallow: {
              to: { element: { type: 'module', fileInternalPath: layers('data') } },
              dependency: OWN,
            },
            message:
              'A use case reaches storage through the port in domain/ports.ts, never data/; server.ts binds the adapter (L4)',
          },
          {
            // Tests inject the fake; the use case itself never reaches for it
            from: inArea(NOT_TESTS(layers('application'))),
            disallow: {
              to: { element: { type: 'module', fileInternalPath: 'testing/**' } },
              dependency: OWN,
            },
            message:
              'A use case takes its store as an argument and never imports testing/: its tests pass the fake (L4)',
          },
          {
            from: inArea(NOT_TESTS(layers('data'))),
            disallow: [{ to: { module: { source: NEXT_AND_REACT } } }, FRAMEWORK_ADAPTERS],
            message:
              'data/ imports no Next.js or React, nor the framework adapters of platform/service, which only the entry files bind: request and cache helpers belong in a separate adapter (L6)',
          },
          {
            from: inArea(NOT_TESTS(layers('ui'))),
            disallow: [
              {
                to: { element: { type: 'module', fileInternalPath: layers('data') } },
                dependency: OWN,
              },
              ...PAYLOAD_AND_TYPES,
              ADAPTER_KIT,
              FRAMEWORK_ADAPTERS,
            ],
            message:
              'ui/ imports no data/, no Payload or plugin types, no Payload adapter kit and no framework adapter of platform/service, which only the entry files bind: a screen gets what it shows from a use case, in the domain’s types (L10)',
          },
          {
            from: inArea(entries('server', 'actions', 'cms')),
            disallow: {
              to: { element: { type: 'module', fileInternalPath: RAW_DATA } },
              dependency: OWN,
            },
            message: `An entry file reaches data/ only through ${ADAPTER_FILE}, the adapter it binds to the use cases (L12)`,
          },
          {
            // The design system: the UI kit and the theme
            from: { element: { type: 'platform', fileInternalPath: NOT_TESTS('{ui,theme}') } },
            disallow: [
              ...PAYLOAD_AND_TYPES,
              { to: { file: { path: GENERATED_TYPES } } },
              { to: { element: { type: 'platform', fileInternalPath: '!{lib,ui,theme}/**' } } },
            ],
            message:
              'The design system imports the kernel and its own UI libraries: no Payload, generated types or platform services (G7)',
          },
          {
            // Generated types belong in data/, cms/, the adapter kit, the rich-text adapter and the config
            from: [
              APP_SOURCE,
              inArea(NOT_TESTS(layers('ui'))),
              inArea(SOURCE),
              {
                element: {
                  type: 'platform',
                  fileInternalPath: `!{payload,richtext,lib,ui,theme}/**`,
                },
              },
              ROOT_SOURCE,
            ],
            disallow: { to: { file: { path: GENERATED_TYPES } } },
            message:
              'Generated Payload types appear only in data/, cms/, the Payload adapter kit, the rich-text adapter and payload.config.ts: map them to our own types (G9)',
          },
          {
            from: [APP_SOURCE, ROOT_SOURCE],
            disallow: ADAPTER_KIT_BUT_SITE,
            message: `The app shell uses platform services only through what they export for it, never the Payload adapter kit but its listed ${PAYLOAD_SITE_FOLDER.slice('src/'.length)} folder: ask the area for what the page needs (G10)`,
          },
          {
            from: { element: { type: 'developer' } },
            disallow: NOT_FOR_DEVELOPER,
            message: `The developer pages import a business area only through its index.ts and server.ts, and never the app shell, the seed or a root file of src/ (${rule(2)}, #2156)`,
          },
        ],
      },
    ],
  },
}

// The adapter file (rule L12): it exports exactly one value, the area's adapter, a constant typed by
// the adapter type its domain/ports.ts declares (a name ending in `Adapter`), so it can never pass a raw query or become a barrel.
// The scan checks the type comes from the ports (scripts/knowledge-map/adapterExports.mjs); lint
// refuses every other form of export. Its selectors are added to the theme's, which flat config
// would otherwise replace for this file.
const ADAPTER_EXPORTS = [
  'ExportAllDeclaration',
  'ExportDefaultDeclaration',
  'ExportNamedDeclaration[source]',
  'ExportNamedDeclaration[declaration=null]',
  'ExportNamedDeclaration > :not(VariableDeclaration)',
  "ExportNamedDeclaration > VariableDeclaration[kind!='const']",
  // Typed by the area's adapter type by name; the scan checks it comes from domain/ports.ts
  "ExportNamedDeclaration > VariableDeclaration > VariableDeclarator:not([id.typeAnnotation.typeAnnotation.type='TSTypeReference'][id.typeAnnotation.typeAnnotation.typeName.name=/Adapter$/])",
  // Exactly one value: one declaration, one export
  'ExportNamedDeclaration > VariableDeclaration[declarations.length>1]',
  'ExportNamedDeclaration ~ ExportNamedDeclaration',
].map((selector) => ({
  selector,
  message: `${ADAPTER_FILE} exports only the area's adapter: \`export const <name>: <Adapter type from domain/ports.ts> = …\`, nothing else (L12)`,
}))

export const adapterFileConfig = (themeRule) => ({
  files: [`src/modules/*/${ADAPTER_FILE}`],
  rules: { 'no-restricted-syntax': [...themeRule, ...ADAPTER_EXPORTS] },
})

// The address file (rule L11, #1981): constants and pure string helpers that import nothing, so
// index.ts can publish them anywhere, the proxy and client components included. Any import, export
// from another file, dynamic import or require is refused, type-only ones too; its selectors are
// added to the theme's, which flat config would otherwise replace for this file.
const ADDRESS_FILE_IMPORTS = [
  'ImportDeclaration',
  'ImportExpression',
  'ExportAllDeclaration',
  'ExportNamedDeclaration[source]',
  'TSImportEqualsDeclaration',
  'TSImportType',
  "CallExpression[callee.name='require']",
].map((selector) => ({
  selector,
  message: `${ADDRESS_FILE} holds the area's page addresses as constants and pure string helpers and imports nothing, so index.ts can publish it anywhere (L11)`,
}))

export const addressFileConfig = (themeRule) => ({
  files: [`src/modules/*/${ADDRESS_FILE}`],
  rules: { 'no-restricted-syntax': [...themeRule, ...ADDRESS_FILE_IMPORTS] },
})
