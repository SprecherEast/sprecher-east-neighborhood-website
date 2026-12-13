import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

/*
 * L7 (#1765): a CMS hook never calls Next.js or React itself. It announces what changed through
 * the Content changed port, and the Next.js adapter at the app edge refreshes the pages. Lint is
 * run on small sources at real paths, so each test fails if the rule stops firing.
 */
const eslint = new ESLint({ cwd: process.cwd() })

async function messagesFor(filePath, source) {
  const [result] = await eslint.lintText(`${source}\nexport const x = 1\n`, { filePath })
  return result.messages.filter((m) => m.ruleId === 'boundaries/dependencies').map((m) => m.message)
}

const HOOK = 'src/modules/news/cms/example.ts'

// The first lint loads the whole config and its plugins: warm it up outside the cases' time limit
beforeAll(() => eslint.lintText('', { filePath: HOOK }), 60_000)

describe('L7: cms/ imports no Next.js or React', () => {
  it.each([
    "import { revalidatePath } from 'next/cache'",
    "import { headers } from 'next/headers'",
    "import type { NextRequest } from 'next/server'",
    "import { cache } from 'react'",
  ])('fails %s', async (source) => {
    expect(await messagesFor(HOOK, source)).toEqual([expect.stringContaining('(L7)')])
  })

  it('lets a hook use the port, the Payload adapter kit and Payload', async () => {
    const source = [
      "import type { ContentChanged } from '@/platform/lib'",
      "import { announcePublishedChanges } from '@/platform/payload/contentChangeHooks'",
      "import type { CollectionConfig } from 'payload'",
    ].join('\n')
    expect(await messagesFor(HOOK, source)).toEqual([])
  })

  it('lets a cms/ test mock Next.js', async () => {
    const source = "import { revalidatePath } from 'next/cache'"
    expect(
      await messagesFor('src/modules/agents/cms/tools/example.payload.test.ts', source),
    ).toEqual([])
  })
})

/*
 * How a hook reaches the core (the owner's decision of 2026-12-12, #1809, #1881): a hook in cms/
 * knows only the port in domain/, and cms.ts, Payload's composition root as server.ts is Next.js's,
 * binds it to use cases and the area's adapter. Only cms.ts may import application/ and
 * data/adapter.ts; no raw data/ file, and cms/ itself neither.
 */
describe('cms.ts binds the hooks; cms/ knows only the port', () => {
  const ROOT = 'src/modules/contact/cms.ts'
  const IN_CMS = 'src/modules/contact/cms/example.ts'

  it.each([
    ["import { contactAdapter } from '../data/adapter'", 'data/'],
    ["import { contactFlowsFor } from '../data/forms'", 'data/'],
  ])('fails %s in a cms/ file', async (source) => {
    expect(await messagesFor(IN_CMS, source)).toEqual([
      expect.stringContaining('cms/ imports only'),
    ])
  })

  it('fails a use case in a cms/ file', async () => {
    const source = "import { findEventPage } from '../application/findEventPage'"
    expect(await messagesFor('src/modules/events/cms/example.ts', source)).toEqual([
      expect.stringContaining('cms/ imports only'),
    ])
  })

  it('lets a cms/ file use the port in domain/', async () => {
    expect(
      await messagesFor(IN_CMS, "import type { ContactFlows } from '../domain/ports'"),
    ).toEqual([])
  })

  it('lets cms.ts bind the adapter and use cases', async () => {
    expect(await messagesFor(ROOT, "import { contactAdapter } from './data/adapter'")).toEqual([])
    const useCase = "import { findEventPage } from './application/findEventPage'"
    expect(await messagesFor('src/modules/events/cms.ts', useCase)).toEqual([])
  })

  it('refuses cms.ts a raw data/ file (L12)', async () => {
    expect(await messagesFor(ROOT, "import { contactFlowsFor } from './data/forms'")).toEqual([
      expect.stringContaining('(L12)'),
    ])
  })

  it('refuses cms.ts the screens', async () => {
    expect(await messagesFor(ROOT, "import { Message } from './ui/Message'")).toEqual([
      expect.stringContaining('cms.ts exports cms/ and domain/'),
    ])
  })
})
