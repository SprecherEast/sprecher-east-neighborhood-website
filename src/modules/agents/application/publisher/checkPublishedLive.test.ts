import { describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import { LINK_HOLD } from '../../domain/autoPublish'
import { LIVE_CHECK_HOLD, takenBackLiveDecision } from '../../domain/liveCheck'
import {
  CLOCK,
  EVENT,
  LINKED_PAGE,
  POST,
  type PublisherHarness,
  publisherHarness,
  SITE,
} from '../../testing/publisherHarness'

/*
 * The live check (#1977), on fakes: an item the publisher put live is checked once more after a few
 * minutes, its own page on the site and every link it shows, and taken back to the review queue
 * with a fixed line when one no longer lands; a "not now" failure is asked again on a later pass,
 * a bounded number of times, then takes it back. It runs once per publish, touches only the
 * version the publisher's own publish put live, and never publishes, whatever the Admin switch says.
 */

/** Where the site serves the harness's post once it is live: its slug, under posts. */
const PAGE = `${SITE}/posts/${POST.slug}`

/** A clock `minutes` after the harness's pass. */
const minutesLater = (minutes: number) => ({
  now: new Date(CLOCK.now.getTime() + minutes * 60_000),
  today: CLOCK.today,
})
const LATER = minutesLater(15)

/** A post the publisher published on the harness's pass; its id. */
async function publishedPost(h: PublisherHarness): Promise<ItemId> {
  const id = await h.ready()
  expect((await h.pass()).published).toHaveLength(1)
  return id
}

/** One pass of live checks at `clock`. */
const check = (h: PublisherHarness, clock = LATER) => h.checkLive(clock)

/** The item was taken back by its live check with `reasons`, and its review says so. */
async function expectTakenBack(h: PublisherHarness, id: ItemId, reasons: string[], at = LATER) {
  const review = h.reviewOf(id)
  expect(review).toMatchObject({
    status: 'published',
    liveCheck: 'taken-back',
    liveCheckedAt: at.now.toISOString(),
    reasons,
  })
  const item = await h.read(id)
  expect(item?.state).toMatchObject({ liveStatus: 'draft', moderationStatus: 'suggested' })
  expect(item?.state.publishDecision?.split('\n').at(-1)).toBe(
    takenBackLiveDecision({ id: review?.id ?? '' }, reasons, at.now),
  )
}

describe('an item the publisher put live', () => {
  it('is checked once its page has had a few minutes, its page and every link landing', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.asked.length = 0
    expect(await check(h, minutesLater(5))).toEqual({
      lands: [],
      takenBack: [],
      waiting: [],
      skipped: [],
    })
    expect(h.asked).toEqual([])

    const pass = await check(h)
    expect(pass.lands).toEqual([h.reviewOf(id)?.id])
    expect(h.asked).toEqual([[PAGE], [LINKED_PAGE, POST.sourceUrl]])
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'lands', reasons: [] })
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })

  it('is checked at an event’s own page, under events, and stays live when it lands', async () => {
    const h = publisherHarness()
    const id = await h.ready(EVENT)
    expect((await h.pass()).published).toHaveLength(1)
    h.asked.length = 0

    expect((await check(h)).lands).toEqual([h.reviewOf(id)?.id])
    expect(h.asked[0]).toEqual([`${SITE}/events/${EVENT.slug}`])
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'lands', reasons: [] })
    expect((await h.read(id, 'events'))?.state.liveStatus).toBe('published')
  })

  it('is checked once: a later pass asks nothing more', async () => {
    const h = publisherHarness()
    await publishedPost(h)
    await check(h)
    h.asked.length = 0
    expect(await check(h, minutesLater(60))).toEqual({
      lands: [],
      takenBack: [],
      waiting: [],
      skipped: [],
    })
    expect(h.asked).toEqual([])
  })

  it('is taken back to the review queue when a link no longer lands, with a fixed reason', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    expect((await check(h)).takenBack).toEqual([h.reviewOf(id)?.id])
    await expectTakenBack(h, id, [LINK_HOLD.broken])
  })

  it('is taken back when its own page on the site does not answer', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(PAGE, { verdict: 'broken', status: 404 })
    await check(h)
    await expectTakenBack(h, id, [LIVE_CHECK_HOLD.page])
  })

  it('is taken back when the site no longer gives it a page', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.stores.site = { ...h.stores.site, itemPath: async () => null }
    await check(h)
    await expectTakenBack(h, id, [LIVE_CHECK_HOLD.page])
  })

  it('asks again after a "not now" failure, then takes it back on its last try', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'unreachable', error: 'timeout' })
    expect((await check(h)).waiting).toEqual([h.reviewOf(id)?.id])
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: null, liveCheckTries: 1 })
    expect((await check(h, minutesLater(30))).waiting).toHaveLength(1)
    expect((await h.read(id))?.state.liveStatus).toBe('published')

    const last = minutesLater(45)
    expect((await check(h, last)).takenBack).toEqual([h.reviewOf(id)?.id])
    await expectTakenBack(h, id, [LINK_HOLD.unreachable], last)
  })

  it('asks again when the check itself fails, and decides nothing', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.network.fails = true
    expect((await check(h)).waiting).toEqual([h.reviewOf(id)?.id])
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: null, liveCheckTries: 1 })
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })
})

describe('what the live check leaves alone', () => {
  it.each([
    [
      'a revision staff drafted',
      (h: PublisherHarness, id: ItemId) =>
        h.posts.desk.saveDraft(
          id,
          { summary: 'Edited.' },
          { decision: 'Edited.', versionOnly: true },
        ),
    ],
    [
      'a version staff published',
      (h: PublisherHarness, id: ItemId) =>
        h.posts.desk.publish(id, { decision: 'Published by staff.', approve: true }),
    ],
    [
      'an item staff took back',
      (h: PublisherHarness, id: ItemId) => h.posts.desk.takeBack(id, { decision: 'Taken back.' }),
    ],
  ])('skips %s, even when a link fails', async (_, change) => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    await change(h, id)
    const before = await h.read(id)
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    expect((await check(h)).skipped).toEqual([h.reviewOf(id)?.id])
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'skipped', reasons: [] })
    expect(await h.read(id)).toEqual(before)
  })

  it('skips a change landing while the links are asked, and takes nothing back', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    const { check: ask } = h.stores.links
    h.stores.links = {
      async check(urls) {
        await h.posts.desk.publish(id, { decision: 'Published by staff.', approve: true })
        return ask(urls)
      },
    }
    expect((await check(h)).skipped).toHaveLength(1)
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })

  it('waits while the version history can’t be read, then skips it', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    const { read } = h.posts.desk
    h.stores.desks.posts = {
      ...h.posts.desk,
      read: async (item) => {
        const found = await read(item)
        return found && { ...found, state: { ...found.state, latestVersion: null } }
      },
    }
    expect((await check(h)).waiting).toHaveLength(1)
    expect((await check(h, minutesLater(30))).waiting).toHaveLength(1)
    expect((await check(h, minutesLater(45))).skipped).toEqual([h.reviewOf(id)?.id])
  })

  it('waits when the take-back does not save, then records one that saved before its review did', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    const { takeBack } = h.posts.desk
    h.stores.desks.posts = { ...h.posts.desk, takeBack: async () => ({ status: 'refused' }) }
    expect((await check(h)).waiting).toHaveLength(1)
    expect((await h.read(id))?.state.liveStatus).toBe('published')

    // The take-back saves, and recording it on the review fails: the next pass records it
    h.stores.desks.posts = { ...h.posts.desk, takeBack }
    const { settleLiveCheck } = h.stores.reviews
    h.stores.reviews = {
      ...h.stores.reviews,
      settleLiveCheck: async () => {
        throw new Error('down')
      },
    }
    expect((await check(h)).waiting).toHaveLength(1)
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
    h.stores.reviews = { ...h.stores.reviews, settleLiveCheck }
    expect((await check(h, minutesLater(30))).takenBack).toHaveLength(1)
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'taken-back', reasons: [LINK_HOLD.broken] })
  })
})

describe('the Admin switch and the live check', () => {
  it('only ever takes back: with the switch off it still checks, and publishes nothing', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    const waiting = await h.ready({
      ...POST,
      title: `${POST.title} 2`,
      externalId: 'city:2',
      contentHash: '2'.repeat(64),
    })
    h.settings.switchOn = false
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    const pass = await check(h)
    expect(pass.takenBack).toEqual([h.reviewOf(id)?.id])
    expect((await h.read(waiting))?.state.liveStatus).toBe('draft')
    expect(h.reviewOf(waiting)).toMatchObject({ status: 'pending', attempts: 0 })
  })
})
