import { execFileSync } from 'node:child_process'

import { describe, expect, it } from 'vitest'

import {
  AREAS,
  classify,
  GROUPS,
  LAYERS,
  matchingRows,
  PACKAGE_FAMILIES,
  packageFamily,
  RULES,
  UNGROUPED_PATHS,
} from './model.mjs'

// One entry per row of table 1.6 in decision record 0026. `paths` are real or realistic tracked
// paths; every one must classify to `group` (null: the row has no group).
const ROWS_1_6 = [
  [
    'src/modules/{nine areas}',
    'business',
    [
      'src/modules/events/index.ts',
      'src/modules/news/domain/post.ts',
      'src/modules/agents/cms/mcp.ts',
      'src/modules/site/ui/Hero.tsx',
      'src/modules/directory/server.ts',
      'src/modules/contact/data/forms.ts',
      'src/modules/roadmap/use-cases/getPlan.ts',
      'src/modules/accounts/actions.ts',
      'src/modules/verification/cms.ts',
      'src/modules/README.md',
    ],
  ],
  [
    'src/app/(frontend)/**, src/app/*.ts(x)',
    'shell',
    [
      'src/app/(frontend)/layout.tsx',
      'src/app/(frontend)/posts/[slug]/page.tsx',
      'src/app/(frontend)/globals.css',
      'src/app/sitemap.ts',
      'src/app/robots.ts',
      'src/app/global-error.tsx',
    ],
  ],
  ['src/payload.config.ts', 'shell', ['src/payload.config.ts', 'src/payload.config.roles.test.ts']],
  [
    'src/proxy.ts, src/environment.d.ts',
    'shell',
    ['src/proxy.ts', 'src/proxy.test.ts', 'src/environment.d.ts'],
  ],
  [
    'src/endpoints/seed/',
    'shell',
    ['src/endpoints/seed/index.ts', 'src/endpoints/seed/data/events.ts'],
  ],
  ['src/platform/lib/', 'kernel', ['src/platform/lib/cn.ts', 'src/platform/lib/content.ts']],
  ['src/platform/ui/', 'design', ['src/platform/ui/Button/Button.tsx']],
  [
    'src/platform/theme/, src/themes/',
    'design',
    ['src/platform/theme/tokens.ts', 'src/themes/default/theme.css'],
  ],
  [
    'src/cssVariables.js, src/imageQualities.js',
    'design',
    ['src/cssVariables.js', 'src/imageQualities.js'],
  ],
  ['src/platform/payload/', 'services', ['src/platform/payload/roles.ts']],
  ['src/platform/richtext/', 'services', ['src/platform/richtext/RichText.tsx']],
  ['src/platform/email/', 'services', ['src/platform/email/smtp.ts']],
  ['src/platform/turnstile/', 'services', ['src/platform/turnstile/verify.ts']],
  ['src/platform/seo/', 'services', ['src/platform/seo/mergeOpenGraph.ts']],
  ['src/platform/analytics/', 'services', ['src/platform/analytics/Umami.tsx']],
  ['src/platform/service/', 'services', ['src/platform/service/runUseCase.ts']],
  [
    'src/app/(payload)/',
    'services',
    [
      'src/app/(payload)/layout.tsx',
      'src/app/(payload)/custom.scss',
      'src/app/(payload)/admin/importMap.js',
      'src/app/(payload)/README.md',
    ],
  ],
  [
    'src/migrations/, src/payload-types.ts',
    'services',
    ['src/migrations/index.ts', 'src/payload-types.ts'],
  ],
  [
    'next.config.js, redirects.js, tailwind.config.mjs, postcss.config.*, public/',
    'shell',
    [
      'next.config.js',
      'redirects.js',
      'tailwind.config.mjs',
      'postcss.config.js',
      'postcss.config.mjs',
      'public/brand/logo.svg',
    ],
  ],
  [
    'docs/architecture/, docs/guidelines/',
    'governance',
    [
      'docs/architecture/README.md',
      'docs/architecture/decisions/0026-architecture-model.md',
      'docs/guidelines/security.md',
    ],
  ],
  [
    'AGENTS.md, CLAUDE.md, GEMINI.md, CONTRIBUTING.md, .claude/rules/',
    'governance',
    [
      'AGENTS.md',
      'CLAUDE.md',
      'GEMINI.md',
      'CONTRIBUTING.md',
      '.claude/rules/claude-code-setup.md',
    ],
  ],
  [
    'other docs/ folders and files',
    'governance',
    [
      'docs/knowledge/index.md',
      'docs/product/vision.md',
      'docs/project.md',
      'docs/project/code-map.md',
      'docs/ui/component-set.md',
      'docs/memory/notes.md',
    ],
  ],
  [
    '.agents/skills/, .claude/skills/',
    'delivery',
    ['.agents/skills/write-code/SKILL.md', '.claude/skills/self-review/SKILL.md'],
  ],
  ['.claude/agents/', 'delivery', ['.claude/agents/worker.md']],
  ['docs/roles/', 'delivery', ['docs/roles/worker.md']],
  ['docs/process/, HANDOFF.md', 'delivery', ['docs/process/project-management.md', 'HANDOFF.md']],
  [
    '.github/, .husky/, .claude/hooks/',
    'delivery',
    [
      '.github/workflows/ci.yml',
      '.github/CODEOWNERS',
      '.husky/pre-commit',
      '.claude/hooks/guard.sh',
    ],
  ],
  ['scripts/', 'delivery', ['scripts/frontmatter.mjs', 'scripts/architecture/model.mjs']],
  ['ops/, ecosystem.config.cjs', 'delivery', ['ops/deploy-release.sh', 'ecosystem.config.cjs']],
  [
    'e2e/, playwright.config.ts, vitest.*, .storybook/',
    'delivery',
    [
      'e2e/contact.spec.ts',
      'playwright.config.ts',
      'vitest.config.ts',
      'vitest.setup.ts',
      '.storybook/main.ts',
    ],
  ],
  ['developer/', 'delivery', ['developer/app/page.tsx', 'developer/config.test.ts']],
  ['intelligence/', 'delivery', ['intelligence/pipeline.yaml', 'intelligence/runner/index.ts']],
  [
    'eslint*.mjs, tsconfig.json, package.json, knip.jsonc, lint-staged.config.mjs, components.json, dotfiles',
    'delivery',
    [
      'eslint.config.mjs',
      'eslint.boundaries.config.mjs',
      'tsconfig.json',
      'package.json',
      'knip.jsonc',
      'lint-staged.config.mjs',
      'components.json',
      '.gitignore',
      '.prettierrc',
      '.env.local.example',
    ],
  ],
  [
    '.claude/settings.json, .claude/launch.json, package-lock.json',
    'delivery',
    ['.claude/settings.json', '.claude/launch.json', 'package-lock.json'],
  ],
  [
    'non-TypeScript files directly in src/app',
    'shell',
    ['src/app/icon.svg', 'src/app/favicon.ico', 'src/app/apple-icon.png', 'src/app/README.md'],
  ],
  ['data/', null, ['data/.gitkeep']],
]

describe('classify: one test per row of table 1.6', () => {
  it.each(ROWS_1_6)('%s', (_row, group, paths) => {
    for (const path of paths) {
      expect({ path, group: classify(path).group }).toEqual({ path, group })
      expect({ path, rows: matchingRows(path).length }).toEqual({ path, rows: 1 })
    }
  })

  it('the npm packages and outside services row is the external group, read from imports', () => {
    expect(GROUPS.map((g) => g.key)).toContain('external')
    expect(packageFamily('@payloadcms/ui')).toBe('payload')
    expect(classify('node_modules/payload/index.js').group).toBeNull()
  })
})

describe('classify: area and layer', () => {
  it('reads the area and the layer of a business area file', () => {
    expect(classify('src/modules/events/domain/upcoming.ts')).toEqual({
      group: 'business',
      area: 'events',
      layer: 'domain/',
    })
    expect(classify('src/modules/agents/cms/tools/x.ts')).toEqual({
      group: 'business',
      area: 'agents',
      layer: 'cms/',
    })
    expect(classify('src/modules/news/server.ts')).toEqual({
      group: 'business',
      area: 'news',
      layer: 'server.ts',
    })
    expect(classify('src/modules/news/index.ts').layer).toBe('index.ts')
    expect(classify('src/modules/news/index.test.ts').layer).toBeNull()
  })

  it('names the platform folder as the area', () => {
    expect(classify('src/platform/payload/roles.ts')).toEqual({
      group: 'services',
      area: 'payload',
      layer: null,
    })
    expect(classify('src/platform/lib/cn.ts').area).toBe('lib')
  })

  it('makes each document folder its own area', () => {
    expect(classify('docs/guidelines/security.md').area).toBe('docs/guidelines')
    expect(classify('docs/ui/a/b.md').area).toBe('docs/ui')
    expect(classify('.agents/skills/x/SKILL.md').area).toBe('.agents/skills')
  })

  it('makes .claude/rules its own area and leaves standalone root documents without one', () => {
    expect(classify('.claude/rules/claude-code-setup.md')).toEqual({
      group: 'governance',
      area: '.claude/rules',
      layer: null,
    })
    expect(classify('AGENTS.md')).toEqual({ group: 'governance', area: null, layer: null })
  })

  it('classifies nested paths under src/modules only for a listed area', () => {
    expect(classify('src/modules/eventz/domain/upcoming.ts')).toEqual({
      group: null,
      area: null,
      layer: null,
    })
    expect(matchingRows('src/modules/eventz/index.ts')).toEqual([])
    expect(classify('src/modules/README.md')).toEqual({
      group: 'business',
      area: null,
      layer: null,
    })
  })

  it('gives a path no row matches no group', () => {
    expect(classify('somewhere/new.txt')).toEqual({ group: null, area: null, layer: null })
  })
})

describe('the narrowed src/app row (issue 1699)', () => {
  it('puts only files directly in src/app in the app shell; src/app/(payload)/ is a platform service', () => {
    expect(classify('src/app/custom.scss').group).toBe('shell')
    expect(classify('src/app/(payload)/custom.scss').group).toBe('services')
    expect(classify('src/app/(payload)/admin/importMap.js').group).toBe('services')
  })

  it('leaves a new folder directly under src/app without a group, so it must be listed', () => {
    expect(classify('src/app/newfolder/page.tsx').group).toBeNull()
  })
})

describe('the repository walk', () => {
  const tracked = execFileSync('git', ['ls-files'], { maxBuffer: 64 * 1024 * 1024 })
    .toString()
    .split('\n')
    .filter(Boolean)

  it('gives every tracked path exactly one group, except the listed empty-in-git paths', () => {
    const none = []
    const several = []
    const ungrouped = []
    for (const path of tracked) {
      const rows = matchingRows(path)
      if (rows.length === 0) none.push(path)
      else if (rows.length > 1) several.push(`${path}: ${rows.join(', ')}`)
      else if (classify(path).group === null) ungrouped.push(path)
    }
    expect(none).toEqual([])
    expect(several).toEqual([])
    expect(ungrouped.every((path) => UNGROUPED_PATHS.includes(path))).toBe(true)
  })

  it('uses only groups that exist', () => {
    const keys = new Set(GROUPS.map((g) => g.key))
    for (const path of tracked) {
      const { group } = classify(path)
      if (group !== null) expect(keys.has(group), path).toBe(true)
    }
  })
})

describe('the tables', () => {
  it('has the eight groups in the record', () => {
    expect(GROUPS.map((g) => g.name)).toEqual([
      'Business areas',
      'App shell',
      'Shared kernel',
      'Design system',
      'Platform services',
      'External systems and libraries',
      'Governance',
      'Delivery',
    ])
  })

  it('has the nine business areas with their subdomain', () => {
    expect(AREAS.map((a) => a.folder)).toEqual([
      'events',
      'news',
      'agents',
      'site',
      'directory',
      'contact',
      'roadmap',
      'accounts',
      'verification',
    ])
    expect(AREAS.filter((a) => a.subdomain === 'core').map((a) => a.folder)).toEqual([
      'events',
      'news',
      'agents',
    ])
  })

  it('has the five layers and the four entry files', () => {
    expect(LAYERS.map((l) => l.folder)).toEqual([
      'domain/',
      'use-cases/',
      'data/',
      'cms/',
      'ui/',
      'index.ts',
      'server.ts',
      'actions.ts',
      'cms.ts',
    ])
  })

  it('sorts packages into the families, other last', () => {
    expect(PACKAGE_FAMILIES.at(-1).key).toBe('other')
    expect(packageFamily('payload')).toBe('payload')
    expect(packageFamily('next/cache')).toBe('nextjs')
    expect(packageFamily('react')).toBe('react')
    expect(packageFamily('zod')).toBe('pure')
    expect(packageFamily('clsx')).toBe('ui-library')
    expect(packageFamily('node:crypto')).toBe('node')
    for (const builtin of ['crypto', 'path', 'fs/promises', 'url', 'node:fs']) {
      expect(packageFamily(builtin), builtin).toBe('node')
    }
    expect(packageFamily('date-fns')).toBe('other')
  })
})

describe('the rules of section 2', () => {
  // Status as the record's section 2 states it: E is enforced; P (partly) and N are new.
  const EXPECTED = {
    G1: 'enforced',
    G2: 'enforced',
    G3: 'enforced',
    G4: 'enforced',
    G5: 'enforced',
    G6: 'new',
    G7: 'new',
    G8: 'new',
    G9: 'new',
    G10: 'new',
    L1: 'new',
    L2: 'new',
    L3: 'new',
    L4: 'new',
    L5: 'enforced',
    L6: 'new',
    L7: 'enforced',
    L8: 'new',
    L9: 'enforced',
    L10: 'new',
    L11: 'enforced',
    L12: 'new',
    L13: 'enforced',
    D1: 'enforced',
    D2: 'new',
    D3: 'new',
  }

  it('has every rule id, once, with the status the record gives it', () => {
    expect(RULES.map((r) => r.id)).toEqual(Object.keys(EXPECTED))
    for (const r of RULES)
      expect({ id: r.id, status: r.status }).toEqual({ id: r.id, status: EXPECTED[r.id] })
  })

  it('gives every rule a title, a source, a target and an import kind', () => {
    for (const r of RULES) {
      expect(r.title.length, r.id).toBeGreaterThan(10)
      expect(r.from, r.id).toBeTruthy()
      expect(r.to, r.id).toBeTruthy()
      expect(['import', 'text', 'data'], r.id).toContain(r.kind)
    }
  })

  it('gives every new rule a replacement, and no enforced rule one', () => {
    for (const r of RULES) {
      if (r.status === 'new') expect(r.replacement?.length, r.id).toBeGreaterThan(10)
      else expect(r.replacement, r.id).toBeNull()
    }
  })

  it('marks the partly enforced rules', () => {
    expect(RULES.filter((r) => r.partly).map((r) => r.id)).toEqual(['L1', 'L3', 'L10'])
  })
})
