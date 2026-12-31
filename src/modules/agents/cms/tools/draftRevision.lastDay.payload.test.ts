import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { revisionFixtures } from '../../testing/revisionFixtures'

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * A live post's last current day on the owner's word (#2189) over real MCP requests to Payload on
 * in-memory SQLite: the day is drafted, `publishItem` makes it live, and nothing else of the post
 * changes. What the day does to the News list is News's (`src/modules/news/domain/current.ts`).
 */

let h: PublishOnRequestHarness

beforeAll(async () => {
  h = await bootPublishOnRequest()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})

const { liveItem, live, latest, revise } = revisionFixtures(() => h)

/** What a visitor reads of the post, apart from its last current day. */
const readable = ({ title, slug, content, meta, publishedAt }: Record<string, unknown>) => ({
  title,
  slug,
  content,
  meta,
  publishedAt,
})

describe('a live post’s last current day', () => {
  it('is drafted, then goes live with publishItem, everything else as it was', async () => {
    const item = await liveItem('posts')
    const before = await live('posts', item.id)
    expect(
      await h.answerOf('draftRevision', { ...item, changes: { activeUntil: '2026-11-30' } }),
    ).toMatchObject({ status: 'revision-drafted', title: item.title, changed: ['activeUntil'] })
    expect((await live('posts', item.id)).activeUntil ?? null).toBeNull()
    expect(await latest('posts', item.id)).toMatchObject({
      _status: 'draft',
      activeUntil: '2026-11-30T12:00:00.000Z',
    })

    await h.answerOf('publishItem', item)
    const after = await live('posts', item.id)
    expect(after.activeUntil).toBe('2026-11-30T12:00:00.000Z')
    expect(readable(after)).toEqual(readable(before))
  })

  it('is cleared with null, and kept by a revision that does not name it', async () => {
    const item = await liveItem('posts', { activeUntil: '2026-11-30T12:00:00.000Z' })
    await h.answerOf('draftRevision', { ...item, changes: { summary: 'New card text.' } })
    expect((await latest('posts', item.id)).activeUntil).toBe('2026-11-30T12:00:00.000Z')
    await h.answerOf('draftRevision', {
      ...item,
      changes: { activeUntil: null },
      addToPending: true,
    })
    await h.answerOf('publishItem', item)
    expect((await live('posts', item.id)).activeUntil).toBeNull()
  })

  it('is refused on an event, and nothing is saved', async () => {
    const item = await liveItem('events')
    const result = await revise(item, { activeUntil: '2026-11-30' })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('Only a post has activeUntil')
    expect(await latest('events', item.id)).toMatchObject({ _status: 'published' })
  })
})
