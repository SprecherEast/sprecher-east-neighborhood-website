import { describe, expect, it } from 'vitest'

import type { PublishedMilestone, PublishedTimeline } from '@/platform/lib/publishedTimeline'

import {
  FOLLOW_UP_CAPS,
  followUpsOfTimelines,
  isLookAt,
  listFollowUps,
  type OpenFollowUp,
  planTimelineSync,
  sameFollowUpKey,
  type StoredTimelineFollowUp,
  type WantedFollowUp,
} from './followUps'

/*
 * The follow-ups list's rules (#2284): which timeline dates are on it and when to look at each,
 * what is due and what has passed on a day, and how the list follows a changed timeline without
 * losing what someone set on it.
 */

const TODAY = '2027-01-12'
const AT = { today: TODAY, siteUrl: 'https://example.test' }

const milestone = (extra: Partial<PublishedMilestone> = {}): PublishedMilestone => ({
  label: 'Jan 12',
  title: 'The Council votes',
  settled: false,
  link: null,
  days: { lookOn: '2027-01-12', until: '2027-01-12' },
  ...extra,
})

const timeline = (...milestones: PublishedMilestone[]): PublishedTimeline => ({
  collection: 'posts',
  id: '7',
  path: '/posts/data-center-rules',
  milestones,
})

const open = (extra: Partial<OpenFollowUp> = {}): OpenFollowUp => ({
  id: '1',
  check: 'Are the new rates out?',
  lookAt: 'https://example.test/rates',
  nextLook: TODAY,
  expected: null,
  item: null,
  note: null,
  milestone: null,
  lastDay: null,
  lastLookedAt: null,
  ...extra,
})

describe('the follow-ups a timeline asks for', () => {
  it('is one for each date nobody has settled, looked at on its day and on its own page', () => {
    const wanted = followUpsOfTimelines(
      [timeline(milestone({ title: 'The hearing', settled: true }), milestone())],
      AT,
    )
    expect(wanted).toEqual([
      {
        milestone: 'posts|7|jan 12|the council votes',
        check: 'Jan 12: The Council votes',
        lookAt: 'https://example.test/posts/data-center-rules',
        ownLink: false,
        nextLook: '2027-01-12',
        expected: 'Jan 12',
        item: { collection: 'posts', id: '7' },
        note: null,
        lastDay: '2027-01-12',
      },
    ])
  })

  it('looks at the date’s own link when it has one', () => {
    const link = 'https://city.example/meeting'
    expect(followUpsOfTimelines([timeline(milestone({ link }))], AT)[0]?.lookAt).toBe(link)
  })

  it('takes a path on the site as the date’s own link', () => {
    const [own] = followUpsOfTimelines([timeline(milestone({ link: '/posts/other' }))], AT)
    expect(own).toMatchObject({ lookAt: 'https://example.test/posts/other', ownLink: true })
  })

  it.each(['//city.example/a', 'http://city.example/a', 'https://city.example/a b'])(
    'looks at its own page when the date’s link is no address the list keeps: %s',
    (link) => {
      const [wanted] = followUpsOfTimelines([timeline(milestone({ link }))], AT)
      expect(wanted?.lookAt).toBe('https://example.test/posts/data-center-rules')
    },
  )

  it('is due at once, and never called passed, when nobody can read its date', () => {
    const [wanted] = followUpsOfTimelines([timeline(milestone({ label: 'Soon', days: null }))], AT)
    expect(wanted).toMatchObject({ nextLook: TODAY, expected: 'Soon', lastDay: null })
  })

  it('is one for the same words twice in one item, and one each in two items', () => {
    const again = milestone({ title: ' The  council votes' })
    expect(followUpsOfTimelines([timeline(milestone(), again)], AT)).toHaveLength(1)
    const event = { ...timeline(milestone()), collection: 'events' as const }
    expect(followUpsOfTimelines([timeline(milestone()), event], AT)).toHaveLength(2)
  })

  it('cuts long words to what the list keeps', () => {
    const title = 'a'.repeat(400)
    const [wanted] = followUpsOfTimelines([timeline(milestone({ title }))], AT)
    expect(wanted?.check).toHaveLength(FOLLOW_UP_CAPS.check)
    expect(wanted?.check.endsWith('…')).toBe(true)
  })
})

describe('the list on a day', () => {
  it('puts the longest waiting first, and says what is due', () => {
    const list = listFollowUps(
      [
        open({ id: 'later', nextLook: '2027-12-01' }),
        open({ id: 'today' }),
        open({ id: 'overdue', nextLook: '2027-01-02' }),
      ],
      TODAY,
    )
    expect(list.map(({ id, due }) => [id, due])).toEqual([
      ['overdue', true],
      ['today', true],
      ['later', false],
    ])
  })

  it('calls a timeline’s date passed only the day after the last day it covers', () => {
    const passedOn = (today: string) =>
      listFollowUps([open({ milestone: 'm', lastDay: '2027-01-12' })], today)[0]?.passed
    expect(passedOn('2027-01-12')).toBe(false)
    expect(passedOn('2027-01-13')).toBe(true)
  })

  it('keeps calling it passed after someone put the next look off', () => {
    const late = open({ milestone: 'm', lastDay: '2027-01-02', nextLook: '2027-02-01' })
    expect(listFollowUps([late], TODAY)[0]).toMatchObject({ due: false, passed: true })
  })

  it('tells a timeline’s own from one that was added, and keeps its bookkeeping to itself', () => {
    const [own, added] = listFollowUps([open({ milestone: 'm' }), open()], TODAY)
    expect([own?.fromTimeline, added?.fromTimeline]).toEqual([true, false])
    expect(own).not.toHaveProperty('milestone')
    expect(own).not.toHaveProperty('lastDay')
  })
})

describe('how the list follows the timelines', () => {
  const [wanted] = followUpsOfTimelines([timeline(milestone())], AT)
  if (!wanted) throw new Error('The timeline gave no follow-up')

  const { ownLink: _ownLink, ...added } = wanted
  const PAGE = wanted.lookAt
  const LINK = 'https://city.example/meeting'
  const row = (extra: Partial<StoredTimelineFollowUp> = {}): StoredTimelineFollowUp => ({
    id: '9',
    milestone: wanted.milestone,
    lookAt: PAGE,
    lastDay: wanted.lastDay,
    ...extra,
  })
  const plan = (now: WantedFollowUp, stored: StoredTimelineFollowUp) =>
    planTimelineSync([now], [stored], AT.siteUrl)

  it('adds a date that is new and lets go of one no longer there', () => {
    const gone = row({ milestone: 'posts|7|jan 5|the hearing' })
    expect(plan(wanted, gone)).toEqual({ add: [added], correct: [], remove: ['9'] })
  })

  it('leaves one that still stands alone, so what someone set on it is kept', () => {
    expect(plan(wanted, row())).toEqual({ add: [], correct: [], remove: [] })
  })

  it.each([
    ['the milestone’s new link', { lookAt: LINK, ownLink: true }, PAGE, LINK],
    ['its new link on the site', { lookAt: `${PAGE}#map`, ownLink: true }, LINK, `${PAGE}#map`],
    ['its item’s new address', { lookAt: `${PAGE}-2027` }, PAGE, `${PAGE}-2027`],
  ])('corrects where to look to %s', (_what, now, stored, lookAt) => {
    expect(plan({ ...wanted, ...now }, row({ lookAt: stored })).correct).toEqual([
      { id: '9', facts: { lookAt, lastDay: wanted.lastDay } },
    ])
  })

  it('keeps an address someone found elsewhere for a milestone with no link', () => {
    expect(plan(wanted, row({ lookAt: LINK })).correct).toEqual([])
  })

  it('corrects the last day it covers', () => {
    expect(plan(wanted, row({ lastDay: null })).correct).toEqual([
      { id: '9', facts: { lookAt: PAGE, lastDay: '2027-01-12' } },
    ])
  })
})

describe('two follow-ups are the same', () => {
  const item = { collection: 'pages', id: '3' } as const

  it('when they ask the same words of the same item, whatever the spacing or capitals', () => {
    expect(sameFollowUpKey({ item, check: 'Are the rates out?' })).toBe(
      sameFollowUpKey({ item, check: '  are the  RATES out? ' }),
    )
  })

  it('and not when the item differs, or the same id is in another content type', () => {
    const check = 'Are the rates out?'
    const keys = [item, { ...item, id: '4' }, { ...item, collection: 'posts' as const }, null].map(
      (of) => sameFollowUpKey({ item: of, check }),
    )
    expect(new Set(keys).size).toBe(4)
  })
})

describe('where a follow-up may send its reader', () => {
  it.each([
    'https://city.example/rates',
    'https://city.example/a?b=c#d',
    'Https://city.example/rates',
  ])('takes %s', (address) => {
    expect(isLookAt(address)).toBe(true)
  })

  it.each([
    ['another scheme', 'http://city.example'],
    ['a script', 'javascript:alert(1)'],
    ['words after it', 'https://city.example and more'],
    ['no address', ''],
    ['no text', null],
    ['too long an address', `https://city.example/${'a'.repeat(FOLLOW_UP_CAPS.lookAt)}`],
  ])('refuses %s', (_what, value) => {
    expect(isLookAt(value)).toBe(false)
  })
})
