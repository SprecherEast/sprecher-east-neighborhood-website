import fs from 'node:fs'
import path from 'node:path'

import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '..')
const eslint = new ESLint({ cwd: ROOT })

// The first run loads the whole config; warm it up outside the time limit of each test
beforeAll(async () => {
  await eslint.lintText('', { filePath: path.join(ROOT, 'developer/app/page.tsx') })
}, 60_000)

describe('ESLint and the developer pages (#1530)', () => {
  // `npm run developer:build` leaves ~6,000 minified files here; flat config's `out/**` and `.next/**`
  // match only at the repository root, so the build folders are named
  it.each(['developer/out/_next/static/chunks/x.js', 'developer/.next/server/x.js'])(
    'does not lint the build output %s',
    async (file) => {
      expect(await eslint.isPathIgnored(path.join(ROOT, file))).toBe(true)
    },
  )

  it('lints the pages themselves', async () => {
    expect(await eslint.isPathIgnored(path.join(ROOT, 'developer/app/page.tsx'))).toBe(false)
  })

  it('stops the site importing the developer pages', async () => {
    const [result] = await eslint.lintText(
      "import Page from '../../developer/app/page'\nexport default Page\n",
      {
        filePath: path.join(ROOT, 'src/app/(frontend)/tools/page.tsx'),
      },
    )
    expect(result.messages.map((m) => m.message).join('\n')).toContain(
      'never imports the developer pages',
    )
  })

  it('still lets src import a folder of its own that is called developer', async () => {
    const [result] = await eslint.lintText(
      "import { x } from '@/platform/developer/thing'\nexport const y = x\n",
      { filePath: path.join(ROOT, 'src/app/(frontend)/tools/page.tsx') },
    )
    expect(result.messages.map((m) => m.message).join('\n')).not.toContain('developer pages')
  })

  it('has the doc say what the config does', () => {
    const doc = fs.readFileSync(path.join(ROOT, 'ops/developer-site.md'), 'utf8')
    expect(doc).toContain('`developer/out/**` and `developer/.next/**`')
  })
})

// The targets are real files: an import that resolves to nothing has no layer to judge
describe('the developer pages follow the dependency rules (#2156)', () => {
  const forms = [
    ['an import', (to: string) => `import '${to}'`],
    ['export from', (to: string) => `export * from '${to}'`],
    ['import()', (to: string) => `export const load = () => import('${to}')`],
    ['require()', (to: string) => `export const load = () => require('${to}')`],
    ['a type import()', (to: string) => `export type T = import('${to}')`],
  ] as const

  async function broken(source: string, file = 'developer/app/page.tsx') {
    const [result] = await eslint.lintText(`${source}\n`, { filePath: path.join(ROOT, file) })
    return result.messages.filter((m) => m.ruleId === 'boundaries/dependencies')
  }

  it.each(forms)('refuses an inner folder by %s, alias or relative path', async (_, form) => {
    for (const to of ['@/modules/news/ui/PostCard', '../../src/modules/news/ui/PostCard']) {
      const messages = await broken(form(to))
      expect(messages.map((m) => m.message).join('\n'), to).toContain('The developer pages import')
    }
  })

  it.each([
    '@/modules/news/domain/listing',
    '@/modules/news/application/findRecentPosts',
    '@/modules/news/data/adapter',
    '@/modules/news/cms/posts',
    '@/modules/news/actions',
    '@/modules/news/cms',
    '@/app/(frontend)/layout',
    '@/endpoints/seed',
    '@/payload.config',
    '@/payload-types',
  ])('refuses %s', async (to) => {
    expect(await broken(`import '${to}'`)).toHaveLength(1)
  })

  it.each(forms)('allows an entry file or the platform by %s', async (_, form) => {
    for (const to of [
      '@/modules/news',
      '@/modules/news/index',
      '@/modules/news/server',
      '../../src/modules/news/server',
      '@/platform/ui/Button',
      '../../src/platform/ui/Button',
    ]) {
      expect(await broken(form(to)), to).toEqual([])
    }
  })

  it('holds a file deeper in developer/, tests included', async () => {
    const source = "import '@/modules/news/ui/PostCard'"
    expect(await broken(source, 'developer/app/map/example.ts')).toHaveLength(1)
    expect(await broken(source, 'developer/example.test.ts')).toHaveLength(1)
  })
})
