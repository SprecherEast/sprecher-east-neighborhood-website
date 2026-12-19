import nextVitals from 'eslint-config-next/core-web-vitals'
import tseslint from 'typescript-eslint'
import unusedImports from 'eslint-plugin-unused-imports'
import eslintConfigPrettier from 'eslint-config-prettier'
import {
  adapterFileConfig,
  addressFileConfig,
  boundariesConfig,
} from './eslint.boundaries.config.mjs'
import { themeTokensConfig } from './eslint.theme.config.mjs'
import { uiKitConfig } from './eslint.ui-kit.config.mjs'

// The import rules of block 4b, named so that RouteLink can keep every one but its own (#1966)
const fontImports = {
  group: ['next/font/*'],
  message: 'Define fonts in src/platform/theme/fonts.ts and import them from there',
}
const linkImports = {
  group: ['next/link'],
  importNames: ['default'],
  allowTypeImports: true,
  message:
    'Use Link, Button or AppLink from src/platform/ui, so the link shows the page-move progress bar (#1966)',
}
const developerImports = {
  // The developer pages import the site, never the other way round (#1530)
  // the repository's own developer/ folder, however far up the path goes; a `developer/` inside src stays allowed
  regex: '^(?:\\.\\./)+developer(?:/|$)',
  message: 'The site never imports the developer pages (developer/ is a separate project, #1530)',
}

export default [
  // ─── 1. Global ignores ───────────────────────────────────────────────────────
  {
    ignores: [
      '.next/**',
      'out/**',
      // The developer pages' build (npm run developer:build): flat config matches these two only at the root
      'developer/.next/**',
      'developer/out/**',
      'storybook-static/**',
      'developer-site/**', // the developer pages and the showcase built into a release (ops/build-release.sh)
      'public/showcase/**',
      'build/**',
      'node_modules/**',
      'data/**',
      '_legacy/**',
      '*.config.js',
      '*.config.mjs',
      '*.config.ts',
      'next-env.d.ts',
      'src/app/(payload)/**',
      'scripts/**',
      'src/migrations/**',
      'src/endpoints/seed/**',
      '.eslintcache',
      '.claude/**',
    ],
  },

  // ─── 2. Next.js recommended rules (flat config since Next 16) ────────────────
  ...nextVitals,

  // ─── 3. TypeScript strict rules ──────────────────────────────────────────────
  ...tseslint.configs.strict,

  // ─── 4. Main rules ──────────────────────────────────────────────────────────
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'unused-imports': unusedImports,
    },
    rules: {
      // ── Unused imports (auto-fixable) ─────────────────────────────────────
      'unused-imports/no-unused-imports': 'error',
      'unused-imports/no-unused-vars': [
        'warn',
        { vars: 'all', varsIgnorePattern: '^_', args: 'after-used', argsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-unused-vars': 'off',

      // ── TypeScript strict ─────────────────────────────────────────────────
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      // `import { type A }` alone becomes `import type { A }`, so lint and bundlers see no runtime import
      '@typescript-eslint/no-import-type-side-effects': 'error',

      // ── React best practices ──────────────────────────────────────────────
      // New in eslint-plugin-react-hooks 7 (Next 16). Off until the 9 places that break them are
      // fixed (#193); then they come back as errors.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/purity': 'off',
      'react/self-closing-comp': 'error',
      'react/jsx-curly-brace-presence': ['error', { props: 'never', children: 'never' }],
      // Disable — modern React handles apostrophes/quotes in JSX fine
      'react/no-unescaped-entities': 'off',

      // ── Max file length ───────────────────────────────────────────────────
      'max-lines': ['error', { max: 250, skipBlankLines: true, skipComments: true }],

      // ── General quality ───────────────────────────────────────────────────
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'always'],
    },
  },

  // ─── 4b. One font definition (#1447): the site's fonts are defined in one file and imported ──────
  // Links go through the kit's AppLink (#1966): it carries the page-move progress bar's signal, so a
  // `next/link` imported anywhere else would load its page with no feedback. Type imports stay allowed.
  {
    files: ['src/**/*.{ts,tsx}', '.storybook/**/*.{ts,tsx}', 'developer/**/*.{ts,tsx}'],
    ignores: ['src/platform/theme/fonts.ts', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [fontImports, linkImports, developerImports],
        },
      ],
    },
  },

  // RouteLink is the one file that wraps next/link; the font and developer rules still hold there
  {
    files: ['src/platform/ui/RouteLink.client.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [fontImports, developerImports] }],
    },
  },

  // ─── 5. Architecture boundaries (errors since #137) ──────────────────────────
  boundariesConfig,

  // ─── 6. Theme tokens only, no raw colours in classes (#146) ──────────────────
  themeTokensConfig,

  // ─── 6b. A storage adapter's one file exports only its adapter (rule L12, #1777) ──
  adapterFileConfig(themeTokensConfig.rules['no-restricted-syntax']),

  // ─── 6c. An area's address file imports nothing (rule L11, #1981) ─────────────
  addressFileConfig(themeTokensConfig.rules['no-restricted-syntax']),

  // ─── 7. The UI kit's controls, no raw form elements outside it (#465) ────────
  uiKitConfig,

  // ─── 8. Prettier must be last ────────────────────────────────────────────────
  eslintConfigPrettier,
]
