import { describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { LinkLanding } from '../../domain/linkLanding'
import { LIVE_CHECK_HOLD } from '../../domain/liveCheck'
import {
  bodyOf,
  EVENT,
  linkNode,
  minutesLater,
  POST,
  type PublisherHarness,
  publisherHarness,
  SITE,
} from '../../testing/publisherHarness'

/*
 * The site's own addresses in the live check (#1977): a server error or a redirect on an item's
 * own page is told from the site's by the collection's control page, asked on the last try; a
 * link written as a full address on the site's own host is one of the site's addresses; and a live
 * path the site's own address can't make an address of is the site's trouble, never the item's.
 */

/** Where the site serves the harness's post, and its collection's control page. */
const PAGE = `${SITE}/posts/${POST.slug}`
const CONTROL = `${SITE}/posts`

/** The three passes of one live check: 15, 30 and 45 minutes after the publish. */
const PASSES = [minutesLater(15), minutesLater(30), minutesLater(45)] as const

type Answer = Partial<LinkLanding> & { verdict: LinkLanding['verdict'] }

/** An item the publisher published on the harness's pass; its id. */
async function published(h: PublisherHarness, item = POST): Promise<ItemId> {
  const id = await h.ready(item)
  expect((await h.pass()).published).toHaveLength(1)
  h.asked.length = 0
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

const SERVER_ERROR: Answer = { verdict: 'broken', status: 502 }
const REDIRECT: Answer = { verdict: 'redirected', status: 200 }

describe('a server error or a redirect on an item’s own page', () => {
  it.each([
    ['a server error', SERVER_ERROR],
    ['a redirect', REDIRECT],
  ])('takes it back on the last try for %s, while the control page lands', async (_, answer) => {
    const h = publisherHarness()
    const id = await published(h)
    h.verdicts.set(PAGE, answer)
    expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'takenBack'])
    expect(h.reviewOf(id)).toMatchObject({
      liveCheck: 'taken-back',
      reasons: [LIVE_CHECK_HOLD.page],
    })
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
    expect(h.asked.filter((urls) => urls.includes(CONTROL))).toEqual([[CONTROL]])
    expect(h.asked.at(-1)).toEqual([CONTROL])
  })

  it('asks an event’s control page, under events', async () => {
    const h = publisherHarness()
    const id = await published(h, EVENT)
    h.verdicts.set(`${SITE}/events/${EVENT.slug}`, SERVER_ERROR)
    expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'takenBack'])
    expect(h.asked.at(-1)).toEqual([`${SITE}/events`])
  })

  it.each([
    ['a server error', SERVER_ERROR],
    ['a refused connection', { verdict: 'unreachable', error: 'ECONNREFUSED' } as Answer],
  ])(
    'records it unreachable, and leaves it live, when the control page fails with %s too',
    async (_, control) => {
      const h = publisherHarness()
      const id = await published(h)
      h.verdicts.set(PAGE, SERVER_ERROR)
      h.verdicts.set(CONTROL, control)
      expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'unreachable'])
      expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'unreachable', reasons: [] })
      expect((await h.read(id))?.state.liveStatus).toBe('published')
    },
  )
})

describe('a live path with no address on the site', () => {
  it('is never taken back: asked again, then recorded unreachable, the item left live', async () => {
    const h = publisherHarness()
    const id = await published(h)
    h.stores.site = { ...h.stores.site, origin: 'not an address' }
    expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'unreachable'])
    expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'unreachable', reasons: [] })
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })
})

describe('a link written as a full address on the site’s own host', () => {
  const SELF = 'https://www.site.example/events/tree-lighting'
  const LINKING = { ...POST, body: bodyOf(`See [the lighting](${SELF}).`, linkNode(SELF)) }

  it.each([
    ['a server error', SERVER_ERROR],
    ['a refused connection', { verdict: 'unreachable', error: 'ECONNREFUSED' } as Answer],
  ])(
    'is judged as the site’s own: %s waits, then is recorded unreachable, never a take-back',
    async (_, answer) => {
      const h = publisherHarness()
      const id = await published(h, LINKING)
      h.verdicts.set(SELF, answer)
      expect(await threePasses(h, id)).toEqual(['waiting', 'waiting', 'unreachable'])
      expect(h.reviewOf(id)).toMatchObject({ liveCheck: 'unreachable', reasons: [] })
      expect((await h.read(id))?.state.liveStatus).toBe('published')
    },
  )
})
