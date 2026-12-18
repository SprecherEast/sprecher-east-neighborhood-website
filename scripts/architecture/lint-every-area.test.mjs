import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

/*
 * The import rules lint enforces in every area since #1820 (decision 0026 section 2.4): one failing
 * and one passing sample each, at real paths in an area not on its port, so a test fails if its rule
 * stops firing. Lint and the scan agreeing on the real code is lint-scan-agree.test.mjs.
 */
const eslint = new ESLint({ cwd: process.cwd() })

async function messagesFor(filePath, source) {
  const [result] = await eslint.lintText(`${source}\nexport const x = 1\n`, { filePath })
  return result.messages.filter((m) => m.ruleId === 'boundaries/dependencies').map((m) => m.message)
}
const fails = async (filePath, source, id) =>
  (await messagesFor(filePath, source)).some((m) => m.includes(id))

beforeAll(() => eslint.lintText('', { filePath: 'src/modules/news/domain/x.ts' }), 60_000)

describe.each([
  ['G6', 'src/platform/lib/example.ts', "import { clsx } from 'clsx'", "import { z } from 'zod'"],
  [
    'G6',
    'src/platform/lib/example.ts',
    "import { Slot } from '@radix-ui/react-slot'",
    "import { z } from 'zod'",
  ],
  [
    'G7',
    'src/platform/ui/Example.tsx',
    "import { PUBLISHED } from '@/platform/payload/published'",
    "import { cn } from '@/platform/lib/cn'",
  ],
  [
    'G9',
    'src/modules/news/ui/Example.tsx',
    "import type { Post } from '@/payload-types'",
    "import type { NewsItem } from '../domain/types'",
  ],
  [
    'G9',
    'src/app/(frontend)/example/page.tsx',
    "import type { Post } from '@/payload-types'",
    "import { findRecentPosts } from '@/modules/news/server'",
  ],
  [
    'G10',
    'src/app/(frontend)/example/page.tsx',
    "import { PUBLISHED } from '@/platform/payload/published'",
    "import { generateMeta } from '@/platform/seo/generateMeta'",
  ],
  [
    'L1',
    'src/modules/news/domain/example.ts',
    "import { createHash } from 'node:crypto'",
    "import { z } from 'zod'",
  ],
  [
    'L1',
    'src/modules/news/domain/example.ts',
    "import { Slot } from '@radix-ui/react-slot'",
    "import { z } from 'zod'",
  ],
  [
    'L3',
    'src/modules/news/application/example.ts',
    "import { cache } from 'react'",
    "import type { NewsItem } from '../domain/types'",
  ],
  [
    'L3',
    'src/modules/accounts/application/example.ts',
    "import 'server-only'",
    "import { runUseCase } from '@/platform/service/runUseCase'",
  ],
  [
    'L4',
    'src/modules/accounts/application/example.ts',
    "import { x } from '../data/accountEmail'",
    "import { x } from '../domain/credentials'",
  ],
  [
    'L6',
    'src/modules/site/data/example.ts',
    "import { cookies } from 'next/headers'",
    "import type { Payload } from 'payload'",
  ],
  [
    'L10',
    'src/modules/news/ui/Example.tsx',
    "import { findPost } from '../data/queries'",
    "import { findRecentPosts } from '../application/findRecentPosts'",
  ],
  [
    'L10',
    'src/modules/news/ui/Example.tsx',
    "import { toImageRef } from '@/platform/payload/imageRef'",
    "import { Badge } from '@/platform/ui/Badge'",
  ],
  [
    'L12',
    'src/modules/news/server.ts',
    "export { findPost } from './data/queries'",
    "export type { NewsItem } from './domain/types'",
  ],
])('%s in %s', (id, file, broken, allowed) => {
  it(`fails ${broken}`, async () => {
    expect(await fails(file, broken, id)).toBe(true)
  })
  it(`allows ${allowed}`, async () => {
    expect(await messagesFor(file, allowed)).toEqual([])
  })
})

// G10's one listed exception (#1865): the app shell may render the Payload-made parts that show on
// public pages, from the adapter kit's `site/` folder, and only from there. Every other kit file
// stays closed to the shell, and the folder stays closed to everyone else the kit is closed to
describe("G10's exception: the adapter kit's site/ folder", () => {
  const layout = 'src/app/(frontend)/layout.tsx'
  const bar = "import { AdminBar } from '@/platform/payload/site/AdminBar.client'"

  it('lets the app shell import from the site/ folder', async () => {
    expect(await messagesFor(layout, bar)).toEqual([])
    expect(await messagesFor('src/app/(frontend)/posts/[slug]/page.tsx', bar)).toEqual([])
  })

  it.each([
    "import { PUBLISHED } from '@/platform/payload/published'",
    "import { isStaff } from '@/platform/payload/roles'",
    "import { x } from '@/platform/payload/previewCopy/classification'",
    "import { BeforeLogin } from '@/platform/payload/admin/BeforeLogin'",
  ])('still refuses any other adapter kit file from the app shell: %s', async (source) => {
    expect(await fails(layout, source, 'G10')).toBe(true)
  })

  it('keeps the folder closed to screens and the design system', async () => {
    expect(await fails('src/modules/news/ui/Example.tsx', bar, 'L10')).toBe(true)
    expect(await fails('src/platform/ui/Example.tsx', bar, 'G7')).toBe(true)
  })
})

describe('tests, stories and testing/ stay out, as in the scan', () => {
  it.each([
    'src/modules/news/application/example.test.ts',
    'src/modules/news/ui/Example.stories.tsx',
    'src/app/(frontend)/example/page.test.tsx',
    'src/payload.config.example.test.ts',
  ])('%s may use a framework or the generated types', async (file) => {
    expect(await messagesFor(file, "import type { Post } from '@/payload-types'")).toEqual([])
  })
})

// G5 allows one route left to run Payload itself, the seed. The preview route asks Accounts who is
// signed in (#1859), so it is an ordinary app shell file: Payload, generated types and the adapter
// kit's role checks are refused there again
describe('G5: only the seed route runs Payload', () => {
  const preview = 'src/app/(frontend)/next/preview/route.ts'
  const runPayload = "import { getPayload } from 'payload'"

  it.each([
    runPayload,
    "import configPromise from '@payload-config'",
    "import type { User } from '@/payload-types'",
    "import { hasAdminOrEditor } from '@/platform/payload/roles'",
  ])('refuses the preview route: %s', async (source) => {
    expect(await messagesFor(preview, source)).not.toEqual([])
  })

  it('lets the preview route ask Accounts and the kernel', async () => {
    const source = [
      "import { getCurrentUser } from '@/modules/accounts/server'",
      "import { roleMay } from '@/platform/lib'",
    ].join('\n')
    expect(await messagesFor(preview, source)).toEqual([])
  })

  it('still lets the seed route run Payload', async () => {
    expect(await messagesFor('src/app/(frontend)/next/seed/route.ts', runPayload)).toEqual([])
  })
})
