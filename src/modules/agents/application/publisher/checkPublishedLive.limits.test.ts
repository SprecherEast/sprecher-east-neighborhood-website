import { describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import { LINK_HOLD } from '../../domain/autoPublish'
import type { LinkLanding } from '../../domain/linkLanding'
import { LIVE_CHECK_HOLD, LIVE_CHECK_LIMITS } from '../../domain/liveCheck'
import {
  hoursLater,
  LINKED_PAGE,
  minutesLater,
  POST,
  type PublisherHarness,
  publisherHarness,
  SITE,
} from '../../testing/publisherHarness'

/*
 * Where the live check stops waiting (#1977), on fakes: every path that asks again ends by the last
 * try. The site's own page that can't be reached is the site's trouble, never the item's, so it is
 * recorded for staff and the item stays live; the check that fails takes back only the publisher's
 * own version; an item that can't be read, or a take-back the site won't save, is recorded for staff;
 * a publish more than a day old is not asked at all; and a staff save landing just before the
 * take-back is left as it is.
 */

/** Where the site serves the harness's post once it is live. */
const PAGE = `${SITE}/posts/${POST.slug}`

/** The three passes of one live check: 15, 30 and 45 minutes after the publish. */
const PASSES = [minutesLater(15), minutesLater(30), minutesLater(45)] as const

/** A post the publisher published on the harness's pass; its id. */
async function publishedPost(h: PublisherHarness): Promise<ItemId> {
  const id = await h.ready()
  expect((await h.pass()).published).toHaveLength(1)
  return id
}

/** Runs the three passes; what each put the review in, by the pass's own name. */
async function threePasses(h: PublisherHarness, id: ItemId) {
  const outcomes: string[] = []
  for (const clock of PASSES) {
    const pass = await h.checkLive(clock)
    const review = h.reviewOf(id)?.id
    const [found] = Object.entries(pass).filter(([, ids]) => ids.includes(review ?? ''))
    outcomes.push(found?.[0] ?? 'none')
  }
  return outcomes
}

describe('the site’s own page that can’t be reached', () => {
  it.each<[string, Partial<LinkLanding> & { verdict: LinkLanding['verdict'] }]>([
    ['refuses the connection', { verdict: 'unreachable', error: 'ECONNREFUSED' }],
    ['resets it', { verdict: 'unreachable', error: 'ECONNRESET' }],
    ['fails its TLS', { verdict: 'unreachable', error: 'ERR_TLS_CERT_ALTNAME_INVALID' }],
    ['times out', { verdict: 'unreachable', error: 'timeout' }],
    ['turns the check away at its edge', { verdict: 'check-by-hand', status: 429 }],
    ['fails on the server', { verdict: 'broken', status: 502 }],
  ])(
    'asks again when the site %s, then records it unreachable and leaves the item live',
    async (_, answer) => {
      const h = publisherHarness()
      const id = await publishedPost(h)
      // The whole site: its control page answers the same (a server error is asked of it)
      h.verdicts.set(PAGE, answer)
      h.verdicts.set(`${SITE}/posts`, answer)
      expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'unreachable'])
      expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'unreachable', reasons: [] })
      expect((await h.read(id))?.state.liveStatus).toBe('published')
    },
  )

  it('still takes it back when the site says it has no such page', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(PAGE, { verdict: 'broken', status: 410 })
    expect(await threePasses(h, id)).toEqual(['takenBack', 'none', 'none'])
    expect(h.reviewOf(id)).toMatchObject({ reasons: [LIVE_CHECK_HOLD.page] })
  })

  it('keeps an outbound link’s rules: one that can’t be reached takes it back on the last try', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'unreachable', error: 'ECONNREFUSED' })
    expect(await threePasses(h, id)).toEqual(['takenBack', 'none', 'none'])
    expect(h.reviewOf(id)).toMatchObject({ reasons: [LINK_HOLD.unreachable] })
  })
})

describe('a check that keeps failing', () => {
  it('takes back the publisher’s own version on the last try', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.network.fails = true
    expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'takenBack'])
    expect(h.reviewOf(id)).toMatchObject({
      liveCheck: 'taken-back',
      reasons: [LIVE_CHECK_HOLD.check],
    })
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
  })

  it('skips an item staff changed before that last try, and takes nothing back', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.stores.links = {
      async check() {
        if (h.reviewOf(id)?.liveCheckTries === LIVE_CHECK_LIMITS.tries - 1) {
          await h.posts.desk.publish(id, { decision: 'Published by staff.', approve: true })
        }
        throw new Error('the check failed')
      },
    }
    expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'skipped'])
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })
})

describe('a store that keeps failing', () => {
  it('records an item that can’t be read by the last try as skipped, for staff', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.stores.desks.posts = {
      ...h.posts.desk,
      read: async () => {
        throw new Error('database locked')
      },
    }
    expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'unchecked'])
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'skipped' })
  })

  it('records a take-back the site won’t save by the last try, with its reasons, for staff', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    h.stores.desks.posts = { ...h.posts.desk, takeBack: async () => ({ status: 'refused' }) }
    expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'notTakenBack'])
    expect(h.reviewOf(id)).toMatchObject({
      liveCheck: 'not-taken-back',
      reasons: [LINK_HOLD.broken],
    })
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })

  it('records a take-back that keeps throwing the same way', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    h.stores.desks.posts = {
      ...h.posts.desk,
      takeBack: async () => {
        throw new Error('database locked')
      },
    }
    expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'notTakenBack'])
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })
})

describe('what the live check no longer asks', () => {
  it('skips a publish more than a day old when its check comes due, asking nothing', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    h.asked.length = 0
    expect((await h.checkLive(hoursLater(25))).skipped).toEqual([h.reviewOf(id)?.id])
    expect(h.asked).toEqual([])
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'skipped' })
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })

  it('leaves a staff save that landed just before the take-back, the version it read no longer the latest', async () => {
    const h = publisherHarness()
    const id = await publishedPost(h)
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    const { takeBack } = h.posts.desk
    h.stores.desks.posts = {
      ...h.posts.desk,
      async takeBack(item, how) {
        await h.posts.desk.saveDraft(
          item,
          { summary: 'Edited.' },
          { decision: 'Edited.', versionOnly: true },
        )
        return takeBack(item, how)
      },
    }
    expect((await h.checkLive(PASSES[0])).skipped).toEqual([h.reviewOf(id)?.id])
    const item = await h.read(id)
    expect(item?.state).toMatchObject({
      liveStatus: 'published',
      publishDecision: expect.stringMatching(/Edited\.$/),
    })
  })
})
