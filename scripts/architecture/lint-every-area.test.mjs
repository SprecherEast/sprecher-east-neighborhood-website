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
    "import { getMediaUrl } from '@/platform/lib/getMediaUrl'",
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

// The area's address file (L11, the owner's decision of 2026-12-13 on #1904, #1981): the contract
// file may publish the page addresses from it, the core never reads it, and it reads nothing, so
// what index.ts publishes stays as safe as the domain
describe("L11: the area's address file", () => {
  const ADDRESS_FILE = 'src/modules/accounts/paths.ts'
  const syntaxMessages = async (source) => {
    const [result] = await eslint.lintText(`${source}\nexport const x = '/x'\n`, {
      filePath: ADDRESS_FILE,
    })
    return result.messages.filter((m) => m.ruleId === 'no-restricted-syntax').map((m) => m.message)
  }

  it('lets index.ts export from it, beside domain/', async () => {
    const source = [
      "export { SIGN_IN_PATH } from './paths'",
      "export { safeReturnPath } from './domain/returnPath'",
    ].join('\n')
    expect(await messagesFor('src/modules/accounts/index.ts', source)).toEqual([])
  })

  it.each([
    ['src/modules/accounts/domain/example.ts', "import { SIGN_IN_PATH } from '../paths'", 'L1'],
    ['src/modules/accounts/domain/example.ts', "import type { x } from '../paths'", 'L1'],
    [
      'src/modules/accounts/domain/example.test.ts',
      "import { SIGN_IN_PATH } from '../paths'",
      'L1',
    ],
    [
      'src/modules/accounts/application/example.ts',
      "import { SIGN_IN_PATH } from '../paths'",
      'L3',
    ],
    [
      'src/modules/accounts/application/example.ts',
      "export { SIGN_IN_PATH } from '../paths'",
      'L3',
    ],
  ])('refuses the core reading it: %s, %s', async (file, source, id) => {
    expect(await fails(file, source, id)).toBe(true)
  })

  it.each([
    'src/modules/accounts/ui/Example.tsx',
    'src/modules/accounts/ui/Example.client.tsx',
    'src/modules/accounts/data/example.ts',
    'src/modules/accounts/cms/example.ts',
    'src/modules/accounts/server.ts',
    'src/modules/accounts/actions.ts',
    'src/modules/accounts/cms.ts',
  ])('lets the adapters and the entry files import it: %s', async (file) => {
    const from = file.split('/').length > 4 ? '../paths' : './paths'
    expect(await messagesFor(file, `import { SIGN_IN_PATH } from '${from}'`)).toEqual([])
  })

  it('keeps it closed to code outside the area, which reads it through index.ts', async () => {
    const page = 'src/app/(frontend)/example/page.tsx'
    expect(
      await messagesFor(page, "import { SIGN_IN_PATH } from '@/modules/accounts/paths'"),
    ).not.toEqual([])
    expect(await messagesFor(page, "import { SIGN_IN_PATH } from '@/modules/accounts'")).toEqual([])
  })

  it.each([
    "import { z } from 'zod'",
    "import type { SocialProvider } from './domain/socialSignIn'",
    "import { RETURN_PARAM } from './domain/returnPath'",
    "export { RETURN_PARAM } from './domain/returnPath'",
    "export * from './domain/returnPath'",
    "export const lazy = () => import('./domain/returnPath')",
    "export type Lazy = typeof import('./domain/returnPath')",
  ])('refuses any import in the address file: %s', async (source) => {
    const messages = await syntaxMessages(source)
    expect(messages.length).toBeGreaterThan(0)
    expect(messages.every((m) => m.includes('(L11)'))).toBe(true)
  })

  it('lets the address file hold constants and pure string helpers', async () => {
    const source = 'export const pagePath = (name: string) => `/auth/${name}`'
    expect(await syntaxMessages(source)).toEqual([])
    expect(await messagesFor(ADDRESS_FILE, source)).toEqual([])
  })
})
