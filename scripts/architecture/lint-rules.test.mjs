import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

/*
 * The dependency rules of decision 0026 that had no breaks when they became errors (G8, L1 with
 * type-only imports, no generated types in domain/, the kernel's imports): lint is run on small
 * sources placed at real paths, so each test fails if its rule stops firing.
 */
const eslint = new ESLint({ cwd: process.cwd() })

// The first run loads the whole config; warm it up outside the 5-second limit of each test.
beforeAll(() => eslint.lintText('', { filePath: 'src/platform/seo/Example.ts' }), 60_000)

async function messagesFor(filePath, source) {
  const [result] = await eslint.lintText(`${source}\nexport const x = 1\n`, { filePath })
  return result.messages.filter((m) => m.ruleId === 'boundaries/dependencies').map((m) => m.message)
}
const fires = async (filePath, source, text) =>
  (await messagesFor(filePath, source)).some((m) => m.includes(text))

describe('G8: only the three adapters import Payload packages among platform services', () => {
  const sources = [
    "import type { Payload } from 'payload'",
    "import { slugify } from 'payload/shared'",
    "import type { Field } from '@payloadcms/ui'",
    "import { x } from 'lexical'",
    "import type { y } from '@lexical/react'",
    "import config from '@payload-config'",
  ]
  it.each(['seo', 'turnstile', 'analytics', 'service'])(
    'refuses them in platform/%s/',
    async (folder) => {
      for (const source of sources) {
        expect(await fires(`src/platform/${folder}/Example.ts`, source, '(G8)'), source).toBe(true)
      }
    },
  )
  it.each(['payload', 'richtext', 'email'])('lets platform/%s/ import them', async (folder) => {
    for (const source of sources) {
      expect(await messagesFor(`src/platform/${folder}/Example.ts`, source), source).toEqual([])
    }
  })
})

describe('L1: domain/ imports no framework, type-only included', () => {
  const frameworks = ['next/cache', 'react', 'react-dom', 'payload', '@payloadcms/ui', 'lexical']
  it.each(frameworks)('refuses a type-only and a value import of %s', async (name) => {
    const path = 'src/modules/news/domain/example.ts'
    expect(await fires(path, `import type { T } from '${name}'`, 'L1'), 'type').toBe(true)
    expect(await fires(path, `import { v } from '${name}'`, 'L1'), 'value').toBe(true)
  })
  it('allows the listed pure libraries, and refuses other packages and Node built-ins (#1820)', async () => {
    const path = 'src/modules/news/domain/example.ts'
    expect(await messagesFor(path, "import { z } from 'zod'")).toEqual([])
    expect(await fires(path, "import { createHash } from 'node:crypto'", 'L1')).toBe(true)
    expect(await fires(path, "import { clsx } from 'clsx'", 'L1')).toBe(true)
  })
  it('refuses the config alias as a type too', async () => {
    const path = 'src/modules/news/domain/example.ts'
    expect(await fires(path, "import type config from '@payload-config'", 'L1')).toBe(true)
    expect(await fires(path, "import config from '@payload-config'", 'L1')).toBe(true)
  })
  it('refuses generated types by alias and by a relative path', async () => {
    const path = 'src/modules/news/domain/example.ts'
    expect(await fires(path, "import type { Media } from '@/payload-types'", 'G9')).toBe(true)
    expect(await fires(path, "import type { Media } from '../../../payload-types'", 'G9')).toBe(
      true,
    )
  })
  it('lets data/ use generated types', async () => {
    const path = 'src/modules/news/data/example.ts'
    expect(await messagesFor(path, "import type { Media } from '@/payload-types'")).toEqual([])
  })
})

describe('G6 (the part with no breaks): the kernel imports no other folder under src/', () => {
  const refused = [
    "import { n } from '@/modules/news/server'",
    "import { Button } from '@/platform/ui/Button'",
    "import { g } from '@/platform/seo/generateMeta'",
    "import { s } from '@/endpoints/seed'",
    "import config from '@payload-config'",
    "import type config from '@payload-config'",
    "import { p } from '@/proxy'",
    "import { c } from '@/cssVariables'",
    "import { a } from '@/app/(frontend)/layout'",
    "import type { Media } from '@/payload-types'",
  ]
  it.each(['src/platform/lib/example.ts', 'src/platform/lib/chart/example.ts'])(
    'refuses other folders in %s',
    async (path) => {
      for (const source of refused) {
        expect(await fires(path, source, 'shared kernel'), source).toBe(true)
      }
    },
  )
  it('holds content.ts to it like every other kernel file, and lets a test read what it checks', async () => {
    expect(await fires('src/platform/lib/content.ts', refused[1], 'shared kernel')).toBe(true)
    expect(await messagesFor('src/platform/lib/example.test.ts', refused[1])).toEqual([])
  })
  it('allows the kernel to import its own folder and zod', async () => {
    expect(await messagesFor('src/platform/lib/example.ts', "import { z } from 'zod'")).toEqual([])
    expect(
      await messagesFor(
        'src/platform/lib/example.ts',
        "import { toFeedPage } from '@/platform/lib/paging'",
      ),
    ).toEqual([])
  })
})

describe('G6: the kernel imports no Payload, type-only included, its tests too (#1697)', () => {
  const payload = [
    "import { slugify } from 'payload/shared'",
    "import type { Field } from 'payload'",
    "import type { DefaultTypedEditorState } from '@payloadcms/richtext-lexical'",
    "import { x } from 'lexical'",
    "import type { y } from '@lexical/react'",
    "import type { Media } from '@/payload-types'",
  ]
  it('refuses the generated types by a relative path too', async () => {
    const source = "import type { Media } from '../../payload-types'"
    expect(await fires('src/platform/lib/example.ts', source, 'no Payload')).toBe(true)
  })
  it.each([
    'src/platform/lib/content.ts',
    'src/platform/lib/example.ts',
    'src/platform/lib/chart/example.ts',
    'src/platform/lib/example.test.ts',
  ])('refuses Payload, its editor and the generated types in %s', async (path) => {
    for (const source of payload) {
      expect(await fires(path, source, 'no Payload'), source).toBe(true)
    }
  })
})
