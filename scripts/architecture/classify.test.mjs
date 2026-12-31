import { describe, expect, it } from 'vitest'

import { classify, GROUPS, matchingRows, packageFamily } from './model.mjs'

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
      'src/modules/roadmap/application/getPlan.ts',
      'src/modules/accounts/actions.ts',
      'src/modules/verification/cms.ts',
      'src/modules/README.md',
    ],
  ],
  [
    'src/app/(frontend)/**, files directly in src/app',
    'shell',
    [
      'src/app/(frontend)/layout.tsx',
      'src/app/(frontend)/posts/[slug]/page.tsx',
      'src/app/(frontend)/globals.css',
      'src/app/sitemap.ts',
      'src/app/robots.ts',
      'src/app/global-error.tsx',
      'src/app/icon.svg',
      'src/app/favicon.ico',
      'src/app/apple-icon.png',
      'src/app/README.md',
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
  ['src/platform/lib/', 'kernel', ['src/platform/lib/paging.ts', 'src/platform/lib/content.ts']],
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
  [
    'src/platform/payload/',
    'services',
    ['src/platform/payload/roles.ts', 'src/platform/payload/site/AdminBar.client.tsx'],
  ],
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
    'eslint*.mjs, eslint-suppressions.json, tsconfig.json, package.json, knip.jsonc, lint-staged.config.mjs, components.json, dotfiles',
    'delivery',
    [
      'eslint.config.mjs',
      'eslint.boundaries.config.mjs',
      'eslint-suppressions.json',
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
