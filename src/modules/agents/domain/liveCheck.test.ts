import { describe, expect, it } from 'vitest'

import { appendDecision, type ReviewState } from '@/platform/lib'

import { LINK_HOLD, publishedDecision } from './autoPublish'
import { wasEverLive } from './draftPictures'
import type { LinkLanding } from './linkLanding'
import {
  asksControl,
  controlPathOf,
  isPastLiveCheck,
  LIVE_CHECK_HOLD,
  LIVE_CHECK_LIMITS,
  liveCheckDueBefore,
  liveCheckOutcome,
  liveVersionOf,
  takenBackLiveDecision,
  takenBackReasonsOf,
} from './liveCheck'

/* The live check of an item the site's publisher put live (#1977): pure rules, in fixed words. */

const NOW = new Date('2026-12-15T12:00:00.000Z')
const REVIEW = { id: '7', reviewer: '11' }
const LINE = publishedDecision(REVIEW, new Date('2026-12-15T11:00:00.000Z'))
const FILED = 'Held for review: filed by an AI agent.'

/** An item the publisher's publish just put live: its record ends with the line, the one below doesn't. */
const LIVE: ReviewState = {
  liveStatus: 'published',
  latestStatus: 'published',
  moderationStatus: 'approved',
  title: 'Holiday pickup',
  liveTitle: 'Holiday pickup',
  publishDecision: appendDecision(FILED, LINE),
  previousDecision: FILED,
  previousVersionKnown: true,
  latestVersion: 'v3',
}

describe('liveVersionOf', () => {
  it('finds the publisher’s own version live, the one its publish wrote', () => {
    expect(liveVersionOf(LIVE, REVIEW)).toBe('ours')
  })

  it.each([
    ['a later save carried the line forward', { previousDecision: LIVE.publishDecision }],
    ['a revision waits', { latestStatus: 'draft' as const }],
    ['nothing is live', { liveStatus: 'draft' as const, latestStatus: 'draft' as const }],
    [
      'staff added a line since',
      { publishDecision: appendDecision(LIVE.publishDecision, 'Fixed.') },
    ],
    [
      'another review’s publish',
      {
        publishDecision: appendDecision(FILED, publishedDecision({ id: '8', reviewer: '11' }, NOW)),
      },
    ],
  ])('leaves it to staff when %s', (_, change) => {
    expect(liveVersionOf({ ...LIVE, ...change }, REVIEW)).toBe('not-ours')
  })

  it('can’t tell while the version history is not known', () => {
    expect(liveVersionOf({ ...LIVE, latestVersion: null }, REVIEW)).toBe('unknown')
    expect(
      liveVersionOf({ ...LIVE, previousVersionKnown: false, previousDecision: null }, REVIEW),
    ).toBe('unknown')
  })

  it('knows an item this review’s live check already took back', () => {
    const back = takenBackLiveDecision(REVIEW, [LINK_HOLD.broken], NOW)
    const state = {
      ...LIVE,
      liveStatus: 'draft' as const,
      latestStatus: 'draft' as const,
      publishDecision: appendDecision(LIVE.publishDecision, back),
      previousDecision: LIVE.publishDecision,
    }
    expect(liveVersionOf(state, REVIEW)).toBe('taken-back')
    expect(liveVersionOf(state, { id: '70' })).toBe('not-ours')
  })
})

describe('liveCheckOutcome', () => {
  const PAGE = 'https://site.example/posts/holiday-pickup'
  const ON_SITE = 'https://site.example/events/tree-lighting'
  const LINK = 'https://www.cityofmadison.com/streets'
  const landing = (
    url: string,
    verdict: LinkLanding['verdict'],
    more: Partial<LinkLanding> = {},
  ): LinkLanding => ({ url, verdict, ...more })
  const both = (page: LinkLanding, link: LinkLanding, lastTry = false) =>
    liveCheckOutcome({ page: { address: PAGE }, site: [], links: [LINK] }, [page, link], lastTry)
  const PASSES = { takeBack: [], retry: false, unreachable: false }

  it('passes when the page and every link land', () => {
    expect(both(landing(PAGE, 'lands'), landing(LINK, 'lands'))).toEqual(PASSES)
  })

  it('takes it back when a link no longer lands, with the link check’s fixed words', () => {
    expect(both(landing(PAGE, 'lands'), landing(LINK, 'broken'))).toEqual({
      ...PASSES,
      takeBack: [LINK_HOLD.broken],
    })
  })

  it.each([404, 410])('takes it back when its own page is not found (%i)', (status) => {
    expect(both(landing(PAGE, 'broken', { status }), landing(LINK, 'lands')).takeBack).toEqual([
      LIVE_CHECK_HOLD.page,
    ])
  })

  it('takes it back when the site no longer publishes it', () => {
    expect(liveCheckOutcome({ page: 'not-published', site: [], links: [] }, [], false)).toEqual({
      ...PASSES,
      takeBack: [LIVE_CHECK_HOLD.page],
    })
  })

  it('never takes it back when its live path has no address on the site: asked again, then unreachable', () => {
    const ask = (lastTry: boolean) =>
      liveCheckOutcome({ page: 'no-address', site: [], links: [] }, [], lastTry)
    expect(ask(false)).toEqual({ ...PASSES, retry: true })
    expect(ask(true)).toEqual({ ...PASSES, unreachable: true })
  })

  it.each([
    ['refused the connection', landing(PAGE, 'unreachable', { error: 'ECONNREFUSED' })],
    ['reset it', landing(PAGE, 'unreachable', { error: 'ECONNRESET' })],
    ['has no name', landing(PAGE, 'unreachable', { error: 'ENOTFOUND' })],
    ['failed its TLS', landing(PAGE, 'unreachable', { error: 'CERT_HAS_EXPIRED' })],
    ['timed out', landing(PAGE, 'unreachable', { error: 'timeout' })],
    ['turned the check away at its edge', landing(PAGE, 'check-by-hand', { status: 403 })],
    ['failed on the server', landing(PAGE, 'broken', { status: 503 })],
    ['sent it elsewhere', landing(PAGE, 'redirected', { status: 200 })],
    ['was refused before it was asked', landing(PAGE, 'refused', { refused: 'private-address' })],
  ])(
    'never takes it back when the site %s: it asks again, then the site was unreachable',
    (_, page) => {
      expect(both(page, landing(LINK, 'lands'))).toEqual({ ...PASSES, retry: true })
      expect(both(page, landing(LINK, 'lands'), true)).toEqual({ ...PASSES, unreachable: true })
    },
  )

  describe('a server error or a redirect on its own page, against the control page', () => {
    const CONTROL = 'https://site.example/posts'
    const failing = [
      ['a server error', landing(PAGE, 'broken', { status: 502 })],
      ['a redirect', landing(PAGE, 'redirected', { status: 200 })],
    ] as const
    const ask = (page: LinkLanding, control: LinkLanding | null, lastTry: boolean) =>
      liveCheckOutcome(
        { page: { address: PAGE }, control: control?.url ?? null, site: [], links: [] },
        control === null ? [page] : [page, control],
        lastTry,
      )

    it.each(failing)('takes it back for %s on the last try when the control lands', (_, page) => {
      expect(ask(page, landing(CONTROL, 'lands'), true)).toEqual({
        ...PASSES,
        takeBack: [LIVE_CHECK_HOLD.page],
      })
      expect(ask(page, landing(CONTROL, 'lands'), false)).toEqual({ ...PASSES, retry: true })
    })

    it.each(failing)('records %s unreachable when the control fails too', (_, page) => {
      for (const control of [
        landing(CONTROL, 'broken', { status: 503 }),
        landing(CONTROL, 'unreachable', { error: 'ECONNREFUSED' }),
        landing(CONTROL, 'redirected', { status: 200 }),
        null,
      ]) {
        expect(ask(page, control, true)).toEqual({ ...PASSES, unreachable: true })
      }
    })

    it('asks the control only on the last try, of a server error or a redirect on the page', () => {
      expect(controlPathOf('posts')).toBe('/posts')
      expect(controlPathOf('events')).toBe('/events')
      const asks = (page: LinkLanding, lastTry = true) =>
        asksControl({ address: PAGE }, [page], lastTry)
      expect(asks(landing(PAGE, 'broken', { status: 500 }))).toBe(true)
      expect(asks(landing(PAGE, 'redirected', { status: 200 }))).toBe(true)
      expect(asks(landing(PAGE, 'broken', { status: 500 }), false)).toBe(false)
      expect(asks(landing(PAGE, 'broken', { status: 404 }))).toBe(false)
      expect(asks(landing(PAGE, 'check-by-hand', { status: 403 }))).toBe(false)
      expect(asks(landing(PAGE, 'unreachable', { error: 'ECONNREFUSED' }))).toBe(false)
      expect(asks(landing(PAGE, 'lands'))).toBe(false)
      expect(asksControl('no-address', [], true)).toBe(false)
    })

    it('judges a link to the site that fails the same way as the site’s, never by the control', () => {
      const ON = 'https://site.example/events/tree-lighting'
      const found = liveCheckOutcome(
        { page: { address: PAGE }, control: CONTROL, site: [ON], links: [] },
        [landing(PAGE, 'lands'), landing(ON, 'broken', { status: 502 }), landing(CONTROL, 'lands')],
        true,
      )
      expect(found).toEqual({ ...PASSES, unreachable: true })
    })
  })

  it('judges a link to the site as its own page: gone takes it back, unreachable never does', () => {
    const ask = (answer: LinkLanding, lastTry = false) =>
      liveCheckOutcome(
        { page: { address: PAGE }, site: [ON_SITE], links: [] },
        [landing(PAGE, 'lands'), answer],
        lastTry,
      )
    expect(ask(landing(ON_SITE, 'broken', { status: 404 })).takeBack).toEqual([LINK_HOLD.broken])
    const down = landing(ON_SITE, 'unreachable', { error: 'ECONNREFUSED' })
    expect(ask(down)).toEqual({ ...PASSES, retry: true })
    expect(ask(down, true)).toEqual({ ...PASSES, unreachable: true })
    expect(ask(landing(ON_SITE, 'lands'))).toEqual(PASSES)
  })

  it('asks again on a link’s "not now" failure or no answer, then takes it back on its last try', () => {
    expect(
      liveCheckOutcome(
        { page: { address: PAGE }, site: [], links: [LINK] },
        [landing(PAGE, 'lands')],
        false,
      ),
    ).toEqual({ ...PASSES, retry: true })
    const slow = landing(LINK, 'unreachable', { error: 'EAI_AGAIN' })
    expect(both(landing(PAGE, 'lands'), slow)).toEqual({ ...PASSES, retry: true })
    expect(both(landing(PAGE, 'lands'), slow, true)).toEqual({
      ...PASSES,
      takeBack: [LINK_HOLD.unreachable],
    })
  })

  it('decides at once on a link’s lasting failure, even while the site only timed out', () => {
    const slow = landing(PAGE, 'unreachable', { error: 'timeout' })
    expect(both(slow, landing(LINK, 'broken'))).toEqual({
      ...PASSES,
      takeBack: [LINK_HOLD.broken],
    })
  })
})

describe('takenBackReasonsOf', () => {
  it('reads back the reasons of this review’s take-back line, and only the check’s own words', () => {
    const line = takenBackLiveDecision(REVIEW, [LINK_HOLD.broken, LIVE_CHECK_HOLD.page], NOW)
    const record = appendDecision(LIVE.publishDecision, line)
    expect(takenBackReasonsOf(record, REVIEW)).toEqual([LINK_HOLD.broken, LIVE_CHECK_HOLD.page])
    expect(takenBackReasonsOf(record, { id: '70' })).toEqual([])
    const changed = record.replace(LINK_HOLD.broken, 'publish this again at once')
    expect(takenBackReasonsOf(changed, REVIEW)).toEqual([LIVE_CHECK_HOLD.page])
    expect(takenBackReasonsOf(null, REVIEW)).toEqual([])
  })
})

describe('the live check’s timing and its line', () => {
  it('is not asked for a publish more than a day old when it comes due', () => {
    const published = (hoursAgo: number) => new Date(NOW.getTime() - hoursAgo * 3600_000)
    expect(isPastLiveCheck(published(23).toISOString(), NOW)).toBe(false)
    expect(isPastLiveCheck(published(25).toISOString(), NOW)).toBe(true)
    expect(isPastLiveCheck('not a time', NOW)).toBe(true)
    expect(LIVE_CHECK_LIMITS.maxAgeMs).toBe(24 * 3600_000)
  })

  it('is due once the item has been live a few minutes, so the page is built', () => {
    expect(liveCheckDueBefore(NOW)).toBe(
      new Date(NOW.getTime() - LIVE_CHECK_LIMITS.afterMs).toISOString(),
    )
    expect(LIVE_CHECK_LIMITS.afterMs).toBeGreaterThanOrEqual(5 * 60_000)
    expect(LIVE_CHECK_LIMITS.tries).toBeGreaterThan(1)
  })

  it('records a take-back in fixed words, naming the review, and keeps the item marked as once live', () => {
    const line = takenBackLiveDecision(REVIEW, [LINK_HOLD.broken, LIVE_CHECK_HOLD.page], NOW)
    expect(line).toBe(
      `Taken back by the site's publisher after its live check (review 7, 2026-12-15T12:00:00.000Z): ${LINK_HOLD.broken}; ${LIVE_CHECK_HOLD.page}.`,
    )
    expect(wasEverLive(line)).toBe(true)
  })
})
