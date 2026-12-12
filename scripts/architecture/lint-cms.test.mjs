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
