import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = path.dirname(fileURLToPath(import.meta.url))

/**
 * Unit tests: pure rules and guards, run in Node with no network and no database file. The few
 * tests that must send real API requests boot Payload on in-memory SQLite (`file::memory:`).
 * Test files sit next to the code they test as `*.test.ts`. Component tests are `*.test.tsx`
 * and start with `// @vitest-environment jsdom`. Tests that start a real database are named
 * `*.payload.test.ts(x)` and get a longer time limit, set in `vitest.setup.ts`.
 */
export default defineConfig({
  resolve: {
    alias: {
      // Same aliases as tsconfig.json. A string key matches "@" or "@/…", not "@payloadcms/…".
      '@': path.join(root, 'src'),
      '@payload-config': path.join(root, 'src/payload.config.ts'),
      // 'server-only' throws outside Next.js; tests load its empty build
      'server-only': path.join(root, 'node_modules/server-only/empty.js'),
    },
  },
  test: {
    include: [
      'src/**/*.test.{ts,tsx}',
      'developer/**/*.test.{ts,tsx}',
      '.storybook/**/*.test.{ts,tsx}',
      '.claude/hooks/**/*.test.mjs',
      '.github/scripts/**/*.test.mjs',
      'ops/**/*.test.mjs',
      'scripts/**/*.test.mjs',
    ],
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    // Every test starts clean: spies, stubbed env vars and stubbed globals are undone before each.
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
})
