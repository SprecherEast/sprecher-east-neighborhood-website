import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { revisionFixtures } from '../../testing/revisionFixtures'

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * How people take part in a live event on the owner's word (#2256) over real MCP requests to Payload
 * on in-memory SQLite: it is drafted, `publishItem` makes it live, and nothing else of the event
 * changes. What the page then says is Events's (`src/modules/events/domain/place.ts`).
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

/** What a visitor reads of the event, apart from how people take part. */
const readable = (event: Record<string, unknown>) => ({
  title: event.title,
  slug: event.slug,
  content: event.content,
  description: event.description,
  date: event.date,
  timeStart: event.timeStart,
  locationName: event.locationName,
  registrationUrl: event.registrationUrl,
})

describe('how people take part in a live event', () => {
  it('is drafted, then goes live with publishItem, everything else as it was', async () => {
    const item = await liveItem('events')
    const before = await live('events', item.id)
    expect(before.locationType).toBe('in-person')

    expect(
      await h.answerOf('draftRevision', { ...item, changes: { locationType: 'virtual' } }),
    ).toMatchObject({
      status: 'revision-drafted',
      title: item.title,
      changed: ['locationType'],
      differsFromLive: ['locationType'],
    })
    expect((await live('events', item.id)).locationType).toBe('in-person')
    expect(await latest('events', item.id)).toMatchObject({
      _status: 'draft',
      locationType: 'virtual',
    })

    await h.answerOf('publishItem', item)
    const after = await live('events', item.id)
    expect(after.locationType).toBe('virtual')
    expect(readable(after)).toEqual(readable(before))
  })

  it('is kept by a revision that does not name it', async () => {
    const item = await liveItem('events', { locationType: 'hybrid' })
    await h.answerOf('draftRevision', { ...item, changes: { summary: 'New card text.' } })
    expect((await latest('events', item.id)).locationType).toBe('hybrid')
  })

  it.each([
    ['a post', 'posts', 'virtual', 'Only an event has'],
    ['a value the site doesn’t have', 'events', 'online', 'locationType'],
  ] as const)('is refused on %s, and nothing is saved', async (_, collection, value, says) => {
    const item = await liveItem(collection)
    const result = await revise(item, { locationType: value })
    expect(result.isError).toBe(true)
    expect(result.text).toContain(says)
    expect(await latest(collection, item.id)).toMatchObject({ _status: 'published' })
  })
})
