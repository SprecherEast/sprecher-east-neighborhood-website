// `classify(path)`: table 1.6 of decision record 0026 as one row per line, each path in one group.

import { AREAS, GENERATED_TYPES_FILE, LAYERS, PLATFORM_SERVICES } from './vocabulary.mjs'

const serviceFolders = PLATFORM_SERVICES.map((s) => s.folder).join('|')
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
    test: new RegExp(`^src/platform/(${serviceFolders})/`),
    area: platformArea,
  },
  { key: 'platform-index', group: 'services', test: /^src\/platform\/[^/]+$/ },
  { key: 'payload-routes', group: 'services', test: /^src\/app\/\(payload\)\// },
  {
    key: 'generated',
    group: 'services',
    test: new RegExp(`^src/migrations/|^${GENERATED_TYPES_FILE.replace(/\./g, '\\.')}$`),
  },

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
    test: /^(eslint[^/]*\.mjs|eslint-suppressions\.json|tsconfig\.json|package\.json|package-lock\.json|knip\.jsonc|lint-staged\.config\.mjs|components\.json|\.[^/]+)$/,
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
