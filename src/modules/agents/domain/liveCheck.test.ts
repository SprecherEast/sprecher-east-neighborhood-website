import { describe, expect, it } from 'vitest'

import { appendDecision, type ReviewState } from '@/platform/lib'

import { LINK_HOLD, publishedDecision } from './autoPublish'
import { wasEverLive } from './draftPictures'
import type { LinkLanding } from './linkLanding'
import {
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
  const LINK = 'https://www.cityofmadison.com/streets'
  const landing = (url: string, verdict: LinkLanding['verdict'], error?: string): LinkLanding => ({
    url,
    verdict,
    ...(error ? { error } : {}),
  })
  const both = (page: LinkLanding, link: LinkLanding, lastTry = false) =>
    liveCheckOutcome({ page: PAGE, links: [LINK] }, [page, link], lastTry)

  it('passes when the page and every link land', () => {
    expect(both(landing(PAGE, 'lands'), landing(LINK, 'lands'))).toEqual({
      takeBack: [],
      retry: false,
    })
  })

  it('takes it back when a link no longer lands, with the link check’s fixed words', () => {
    expect(both(landing(PAGE, 'lands'), landing(LINK, 'broken'))).toEqual({
      takeBack: [LINK_HOLD.broken],
      retry: false,
    })
  })

  it.each(['broken', 'redirected', 'refused', 'check-by-hand'] as const)(
    'takes it back when its own page is %s',
    (verdict) => {
      expect(both(landing(PAGE, verdict), landing(LINK, 'lands')).takeBack).toEqual([
        LIVE_CHECK_HOLD.page,
      ])
    },
  )

  it('takes it back when its own page has no address on the site', () => {
    expect(liveCheckOutcome({ page: null, links: [] }, [], false)).toEqual({
      takeBack: [LIVE_CHECK_HOLD.page],
      retry: false,
    })
  })

  it('asks again on a "not now" failure or no answer, until its last try', () => {
    const slow = both(landing(PAGE, 'unreachable', 'timeout'), landing(LINK, 'lands'))
    expect(slow).toEqual({ takeBack: [], retry: true })
    expect(
      liveCheckOutcome({ page: PAGE, links: [LINK] }, [landing(PAGE, 'lands')], false),
    ).toEqual({ takeBack: [], retry: true })
    expect(both(landing(PAGE, 'lands'), landing(LINK, 'unreachable', 'EAI_AGAIN'), true)).toEqual({
      takeBack: [LINK_HOLD.unreachable],
      retry: false,
    })
    expect(both(landing(PAGE, 'unreachable', 'timeout'), landing(LINK, 'lands'), true)).toEqual({
      takeBack: [LIVE_CHECK_HOLD.page],
      retry: false,
    })
  })

  it('decides at once on a lasting failure, even while another link only timed out', () => {
    expect(both(landing(PAGE, 'unreachable', 'timeout'), landing(LINK, 'broken'))).toEqual({
      takeBack: [LINK_HOLD.broken],
      retry: false,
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
