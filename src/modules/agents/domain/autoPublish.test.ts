import { describe, expect, it } from 'vitest'

import {
  dailyLimitReached,
  dayBefore,
  heldDecision,
  isTooOld,
  LINK_HOLD,
  leadTimeHolds,
  linkOutcome,
  linksOf,
  pictureHolds,
  PUBLISHER_HOLD,
  PUBLISHER_LIMITS,
  publishedDecision,
  reviewerMayReview,
  siteAddress,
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

describe('linksOf', () => {
  const link = (url: string) => ({ type: 'link', fields: { linkType: 'custom', url } })
  const bodyWith = (...urls: string[]) => ({ root: { children: urls.map(link) } })

  it('asks every web link in the text and the item’s own links, each once', () => {
    const body = {
      root: {
        children: [
          link('https://a.example/x'),
          { type: 'block', fields: { linkUrl: 'http://b.example/y' } },
        ],
      },
    }
    expect(linksOf(body, 'https://reg.example/', null, 'https://a.example/x')).toEqual({
      web: ['https://a.example/x', 'http://b.example/y', 'https://reg.example/'],
      sitePaths: [],
      internal: [],
      neither: [],
    })
  })

  it('sorts out the paths on the site and the links to its own documents, to be asked on the site', () => {
    const internal = {
      type: 'link',
      fields: { linkType: 'internal', doc: { relationTo: 'posts', value: 7 } },
    }
    const body = { root: { children: [link('/events/local'), internal] } }
    expect(linksOf(body, '/news')).toEqual({
      web: [],
      sitePaths: ['/events/local', '/news'],
      internal: [{ collection: 'posts', id: '7' }],
      neither: [],
    })
  })

  it.each([
    ['a protocol-relative address', '//evil.example/x'],
    ['a backslash after the slash', '/\\evil.example'],
    ['a script', 'javascript:alert(1)'],
    ['a mail address', 'mailto:hi@example.com'],
    ['a phone number', 'tel:+16085550100'],
    ['data', 'data:text/html,hi'],
    ['another scheme', 'ftp://files.example/x'],
    ['a bare www name', 'www.example.com'],
    ['an empty address', ''],
    ['an address with a space around it', ' https://a.example/x'],
  ])('names %s as neither a web address nor a site path', (_, url) => {
    expect(linksOf(bodyWith(url))).toEqual({ web: [], sitePaths: [], internal: [], neither: [url] })
    expect(linksOf(null, url).neither).toEqual([url])
  })

  it('reads an item with no registration or source link as having none', () => {
    expect(linksOf(null, null, undefined)).toEqual({
      web: [],
      sitePaths: [],
      internal: [],
      neither: [],
    })
  })
})

describe('siteAddress', () => {
  it('gives a path its full address on the site’s own public origin', () => {
    expect(siteAddress('https://site.example', '/events/local?x=1')).toBe(
      'https://site.example/events/local?x=1',
    )
    expect(siteAddress('https://site.example/', '/')).toBe('https://site.example/')
  })

  it.each([
    ['no web address', 'site.example'],
    ['another scheme', 'ftp://site.example'],
    ['an empty one', ''],
  ])('gives none when the site’s own address is %s', (_, origin) => {
    expect(siteAddress(origin, '/events/local')).toBeNull()
  })

  it.each(['//evil.example/x', '/\\evil.example', 'https://evil.example/', 'events'])(
    'gives none for %s, which is no path on the site',
    (path) => {
      expect(siteAddress('https://site.example', path)).toBeNull()
    },
  )
})

describe('linkOutcome', () => {
  const landing = (verdict: LinkLanding['verdict'], extra: Partial<LinkLanding> = {}) => ({
    url: `https://${verdict}${extra.error ?? ''}.example/`,
    verdict,
    ...extra,
  })
  const outcome = (...landings: LinkLanding[]) =>
    linkOutcome(
      landings.map((each) => each.url),
      landings,
    )

  it('passes when every link lands on its page, or when there is none', () => {
    expect(outcome(landing('lands'), { ...landing('lands'), url: 'https://two.example/' })).toEqual(
      { holds: [], retry: false },
    )
    expect(linkOutcome([], [])).toEqual({ holds: [], retry: false })
  })

  it.each(['redirected', 'check-by-hand', 'broken', 'unreachable', 'refused'] as const)(
    'holds on a link that is %s',
    (verdict) => {
      expect(outcome(landing('lands'), landing(verdict, { error: 'ECONNREFUSED' }))).toEqual({
        holds: [LINK_HOLD[verdict]],
        retry: false,
      })
    },
  )

  it.each(['timeout', 'EAI_AGAIN', 'ETIMEOUT', 'ESERVFAIL'])(
    'asks again later when only a %s stood in the way',
    (error) => {
      expect(outcome(landing('lands'), landing('unreachable', { error }))).toEqual({
        holds: [],
        retry: true,
      })
    },
  )

  it('holds when anything else failed beside a timeout', () => {
    const slow = landing('unreachable', { error: 'timeout' })
    const broken = landing('broken')
    expect(outcome(slow, broken, { ...broken, url: 'https://other.example/' })).toEqual({
      holds: [LINK_HOLD.broken],
      retry: false,
    })
  })

  it('never passes a link it asked about and got no answer for: it asks again later', () => {
    const lands = landing('lands')
    expect(linkOutcome([lands.url, 'https://unanswered.example/'], [lands])).toEqual({
      holds: [],
      retry: true,
    })
    expect(linkOutcome(['https://unanswered.example/'], [])).toEqual({ holds: [], retry: true })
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
