import { revalidatePath } from 'next/cache'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { revisionFixtures } from '../../testing/revisionFixtures'

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * A publish over the connector refreshes the live page in time (#1853). Next applies the refreshes
 * a route handler asks for once, when the handler hands back its answer; one asked for after that
 * is dropped. So each test reads what was refreshed at that moment, over real MCP requests to
 * Payload on in-memory SQLite, as `/api/mcp` serves them.
 */

let h: PublishOnRequestHarness

beforeAll(async () => {
  h = await bootPublishOnRequest()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})

const { liveItem, live, revise } = revisionFixtures(() => h)

/** Calls a tool and answers the addresses refreshed by the time its answer was handed back. */
async function refreshedByAnswer(name: 'publishItem', item: Record<string, unknown>) {
  vi.mocked(revalidatePath).mockClear()
  let refreshed: string[] = []
  const result = await h.mcp.tool(name, item, h.owner, () => {
    refreshed = vi.mocked(revalidatePath).mock.calls.map(([path]) => path)
  })
  expect(result.isError).toBe(false)
  return refreshed
}

describe('publishing a revision of a live item', () => {
  it.each(['events', 'posts'] as const)(
    'refreshes the live %s page before the answer is handed back',
    async (collection) => {
      const item = await liveItem(collection)
      const { slug } = await live(collection, item.id)
      expect((await revise(item, { bodyMarkdown: 'The rules changed again.' })).isError).toBe(false)
      expect(await refreshedByAnswer('publishItem', item)).toContain(`/${collection}/${slug}`)
    },
  )
})

describe('publishing a held draft', () => {
  it('refreshes its new page before the answer is handed back', async () => {
    const item = await h.heldDraft()
    const refreshed = await refreshedByAnswer('publishItem', item)
    const { slug } = await live('posts', item.id)
    expect(refreshed).toContain(`/posts/${slug}`)
  })
})
