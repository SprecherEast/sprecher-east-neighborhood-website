import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

/*
 * Browser code never imports a use case (the owner's decision of 2026-12-06, #1766). Use cases
 * stop carrying the `server-only` build guard (decision 0026, phase three), so this lint limit is
 * what keeps them out of the browser bundle; the guard stays in data/ and server.ts. "Business
 * layer" is read as application/ (decision 0026, amendment 2026-12-06-scan-counts-no-generated-files): domain rules and types stay open to the
 * browser, because they are plain TypeScript with no framework (L1) that client forms validate with.
 */
const eslint = new ESLint({ cwd: process.cwd() })

// The first run loads the whole config; warm it up outside the 5-second limit of each test.
beforeAll(() => eslint.lintText('', { filePath: 'src/modules/news/ui/Example.tsx' }), 60_000)
const LIMIT = 'never imports data/ or application/'

async function messagesFor(filePath, source) {
  const [result] = await eslint.lintText(`${source}\nexport const x = 1\n`, { filePath })
  return result.messages.filter((m) => m.ruleId === 'boundaries/dependencies').map((m) => m.message)
}

// by alias, so the same line resolves from any folder under ui/
const USE_CASE = "import { getPostBySlug } from '@/modules/news/application/getPostBySlug'"
const DATA = "import { findPost } from '@/modules/news/data/queries'"
const DOMAIN = "import { toSearchHref } from '../domain/search'"

describe('client code imports no use case and no data/', () => {
  it.each([
    'src/modules/news/ui/Example.client.tsx',
    'src/modules/news/ui/Example.client.ts',
    'src/modules/news/ui/nested/Example.client.tsx',
    'src/modules/news/ui/useExample.ts',
    'src/modules/news/ui/api.ts',
  ])('fails %s when it imports a use case', async (file) => {
    expect(await messagesFor(file, USE_CASE)).toEqual([expect.stringContaining(LIMIT)])
  })

  it('fails a client file that imports data/', async () => {
    // L10 refuses data/ in every ui/ file, so its message is the one shown
    const file = 'src/modules/news/ui/Example.client.tsx'
    expect(await messagesFor(file, DATA)).toEqual([expect.stringContaining('(L10)')])
  })

  it('lets a server component call a use case, and client code use domain rules', async () => {
    expect(await messagesFor('src/modules/news/ui/Example.tsx', USE_CASE)).toEqual([])
    expect(await messagesFor('src/modules/news/ui/Example.client.tsx', DOMAIN)).toEqual([])
  })
})

// Lint sees client code by its file name, so a 'use client' file must be named as one
const CLIENT_NAME =
  /\/ui\/(?:.+\/)?(?:[^/]+\.client\.tsx?|use[^/]*\.ts|api\.ts)$|\/cms\/[^/]+\.client\.tsx?$/
const USE_CLIENT = /^\s*['"]use client['"]/

describe('every module file that runs in the browser is named as client code', () => {
  const files = execFileSync('git', ['ls-files', '-z', '--', 'src/modules'], { encoding: 'utf8' })
    .split('\0')
    .filter((file) => /\.tsx?$/.test(file) && !/\.(test|stories)\.tsx?$/.test(file))
  const client = files.filter((file) => USE_CLIENT.test(fs.readFileSync(file, 'utf8')))

  it('finds the client files', () => {
    expect(client.length).toBeGreaterThan(0)
  })

  it('names each one so the limit above applies to it', () => {
    expect(client.filter((file) => !CLIENT_NAME.test(file))).toEqual([])
  })

  it('recognizes the names the lint limit uses, and not a server component', () => {
    expect(CLIENT_NAME.test('src/modules/news/ui/Card.client.tsx')).toBe(true)
    expect(CLIENT_NAME.test('src/modules/accounts/ui/useSignedInAccount.ts')).toBe(true)
    expect(CLIENT_NAME.test('src/modules/news/ui/Card.tsx')).toBe(false)
  })
})
