import { describe, expect, it } from 'vitest'

import {
  dailyLimitReached,
  dayBefore,
  heldDecision,
  isTooOld,
  LINK_HOLD,
  leadTimeHolds,
  linkOutcome,
  linksToCheck,
  pictureHolds,
  PUBLISHER_HOLD,
  PUBLISHER_LIMITS,
  publishedDecision,
  reviewerMayReview,
} from './autoPublish'
import { wasEverLive } from './draftPictures'
import type { LinkLanding } from './linkLanding'
import { MIN_LEAD_DAYS } from './publishRule.generated'

const NOW = new Date('2026-12-15T12:00:00.000Z')
const HOUR = 60 * 60 * 1000

describe('reviewerMayReview', () => {
  const client = {
    agentId: '11',
    enabled: true,
    expiresAt: null,
    scopes: ['read', 'review'] as ('read' | 'review' | 'suggest')[],
  }

  it('lets an account review while every client acting as it is on and holds review', () => {
    expect(reviewerMayReview([client], '11', NOW)).toBe(true)
    expect(
      reviewerMayReview(
        [client, { ...client, expiresAt: new Date(NOW.getTime() + HOUR) }],
        '11',
        NOW,
      ),
    ).toBe(true)
  })

  it.each([
    ['no client acts as the account', []],
    ['review was unticked', [{ ...client, scopes: ['read'] }]],
    [
      'review sits with suggest, so a request would lose it',
      [{ ...client, scopes: ['review', 'suggest'] }],
    ],
    ['the client was switched off', [{ ...client, enabled: false }]],
    ['the client expired', [{ ...client, expiresAt: new Date(NOW.getTime() - 1) }]],
    ['the client acts as another account', [{ ...client, agentId: '12' }]],
    ['one of two clients is off', [client, { ...client, enabled: false }]],
  ] as const)('stops when %s', (_, clients) => {
    expect(reviewerMayReview(clients as never, '11', NOW)).toBe(false)
  })
})

describe('the review’s age and the daily limit', () => {
  it('is too old past 72 hours, or with a time it can’t read', () => {
    expect(isTooOld(new Date(NOW.getTime() - 72 * HOUR).toISOString(), NOW)).toBe(false)
    expect(isTooOld(new Date(NOW.getTime() - 72 * HOUR - 1).toISOString(), NOW)).toBe(true)
    expect(isTooOld('not a time', NOW)).toBe(true)
  })

  it('counts the last 24 hours, and stops at its share', () => {
    expect(dayBefore(NOW)).toBe('2026-12-14T12:00:00.000Z')
    expect(dailyLimitReached(PUBLISHER_LIMITS.publishedPerDay - 1)).toBe(false)
    expect(dailyLimitReached(PUBLISHER_LIMITS.publishedPerDay)).toBe(true)
  })
})

describe('pictureHolds', () => {
  const pictured = { coverId: '5', previewImageId: '5', body: null }

  it('passes a library cover that is also the link preview, with no picture line left', () => {
    expect(pictureHolds(pictured, true, 0)).toEqual([])
  })

  it('names each picture condition that fails', () => {
    expect(pictureHolds({ ...pictured, coverId: null }, false, 0)).toEqual([
      PUBLISHER_HOLD.noPicture,
      PUBLISHER_HOLD.preview,
    ])
    expect(pictureHolds(pictured, false, 0)).toEqual([PUBLISHER_HOLD.notLibrary])
    expect(pictureHolds({ ...pictured, previewImageId: '6' }, true, 0)).toEqual([
      PUBLISHER_HOLD.preview,
    ])
    expect(pictureHolds(pictured, true, 1)).toEqual([PUBLISHER_HOLD.pictureLine])
  })
})

describe('leadTimeHolds', () => {
  it('passes an event at least the lead time after today, in days of the calendar', () => {
    expect(leadTimeHolds('2026-12-19', '2026-12-15', 4)).toEqual([])
    expect(leadTimeHolds('2026-12-19T00:00:00.000Z', '2026-12-15', 4)).toEqual([])
    expect(leadTimeHolds('2027-01-02', '2026-12-30', 3)).toEqual([])
  })

  it('holds one sooner, today or past, and one with a day it can’t read', () => {
    expect(leadTimeHolds('2026-12-18', '2026-12-15', 4)).toEqual([PUBLISHER_HOLD.leadTime])
    expect(leadTimeHolds('2026-12-15', '2026-12-15', 4)).toEqual([PUBLISHER_HOLD.leadTime])
    expect(leadTimeHolds('2026-12-01', '2026-12-15', 0)).toEqual([PUBLISHER_HOLD.leadTime])
    for (const day of ['', 'soon', '2026-02-30', null]) {
      expect(leadTimeHolds(day, '2026-12-15', 4)).toEqual([PUBLISHER_HOLD.eventDay])
    }
  })

  it('reads the pipeline’s lead time by default', () => {
    expect(MIN_LEAD_DAYS).toBeGreaterThanOrEqual(0)
    const day = new Date(Date.UTC(2026, 11, 15 + MIN_LEAD_DAYS)).toISOString().slice(0, 10)
    expect(leadTimeHolds(day, '2026-12-15')).toEqual([])
  })
})

describe('linksToCheck', () => {
  const body = {
    root: {
      children: [
        { type: 'link', fields: { linkType: 'custom', url: 'https://a.example/x' } },
        { type: 'link', fields: { linkType: 'custom', url: 'mailto:hi@example.com' } },
        { type: 'link', fields: { linkType: 'custom', url: '/events/local' } },
        { type: 'block', fields: { linkUrl: 'http://b.example/y' } },
      ],
    },
  }

  it('asks every web link in the text and the item’s own links, each once', () => {
    expect(linksToCheck(body, 'https://reg.example/', null, 'https://a.example/x')).toEqual([
      'https://a.example/x',
      'http://b.example/y',
      'https://reg.example/',
    ])
  })
})

describe('linkOutcome', () => {
  const landing = (verdict: LinkLanding['verdict'], extra: Partial<LinkLanding> = {}) => ({
    url: `https://${verdict}.example/`,
    verdict,
    ...extra,
  })

  it('passes when every link lands on its page, or when there is none', () => {
    expect(linkOutcome([landing('lands'), landing('lands')])).toEqual({ holds: [], retry: false })
    expect(linkOutcome([])).toEqual({ holds: [], retry: false })
  })

  it.each(['redirected', 'check-by-hand', 'broken', 'unreachable', 'refused'] as const)(
    'holds on a link that is %s',
    (verdict) => {
      expect(linkOutcome([landing('lands'), landing(verdict, { error: 'ECONNREFUSED' })])).toEqual({
        holds: [LINK_HOLD[verdict]],
        retry: false,
      })
    },
  )

  it('asks again later when only timeouts stood in the way, and holds when anything else failed too', () => {
    const slow = landing('unreachable', { error: 'timeout' })
    expect(linkOutcome([landing('lands'), slow])).toEqual({ holds: [], retry: true })
    expect(linkOutcome([slow, landing('broken'), landing('broken')])).toEqual({
      holds: [LINK_HOLD.broken],
      retry: false,
    })
  })
})

describe('the decision lines', () => {
  const review = { id: '7', reviewer: '11' }

  it('name the review, its reviewer and the time, in fixed words', () => {
    expect(publishedDecision(review, NOW)).toBe(
      "Published by the site's publisher after a separate review (review 7, reviewer account 11, 2026-12-15T12:00:00.000Z).",
    )
    expect(heldDecision(review, [PUBLISHER_HOLD.stale, LINK_HOLD.broken], NOW)).toBe(
      "Kept as a draft by the site's publisher (review 7, 2026-12-15T12:00:00.000Z): the item changed after it was reviewed; a link answers with an error.",
    )
  })

  it('marks a published item as one that was live, so it is never published again as new', () => {
    expect(wasEverLive(publishedDecision(review, NOW))).toBe(true)
    expect(wasEverLive(heldDecision(review, [PUBLISHER_HOLD.stale], NOW))).toBe(false)
  })
})
