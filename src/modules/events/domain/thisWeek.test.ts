import { describe, expect, it } from 'vitest'

import {
  clampWhole,
  THIS_WEEK_LIMITS,
  thisWeekSeeAll,
  toEventsThisWeekProps,
  windowEnd,
  type ThisWeekRequest,
} from './thisWeek'
import type { EventSummary } from './types'

describe('the "this week" window (#122)', () => {
  it('ends `days` whole days after today, so 7 holds today and the six days after', () => {
    expect(windowEnd('2026-10-27T00:00:00.000Z', 7)).toBe('2026-11-03T00:00:00.000Z')
    expect(windowEnd('2026-10-27T00:00:00.000Z', 1)).toBe('2026-10-28T00:00:00.000Z')
  })

  it('stays on midnight UTC across a daylight-saving change and a month end', () => {
    // US clocks fall back on 2026-11-01; stored dates are midnight UTC, so the window must be too
    expect(windowEnd('2026-10-30T00:00:00.000Z', 3)).toBe('2026-11-02T00:00:00.000Z')
    expect(windowEnd('2026-12-29T00:00:00.000Z', 31)).toBe('2027-01-29T00:00:00.000Z')
  })
})

describe('clampWhole', () => {
  it('keeps a number inside the bounds, as a whole number', () => {
    expect(clampWhole(0, THIS_WEEK_LIMITS.days)).toBe(1)
    expect(clampWhole(99, THIS_WEEK_LIMITS.days)).toBe(31)
    expect(clampWhole(4.6, THIS_WEEK_LIMITS.limit)).toBe(5)
    expect(clampWhole(10, THIS_WEEK_LIMITS.limit)).toBe(6)
  })

  it('falls back to the default when there is no number', () => {
    expect(clampWhole(null, THIS_WEEK_LIMITS.days)).toBe(7)
    expect(clampWhole(undefined, THIS_WEEK_LIMITS.limit)).toBe(3)
    expect(clampWhole(Number.NaN, THIS_WEEK_LIMITS.limit)).toBe(3)
  })
})

const summary = (slug: string): EventSummary => ({
  id: String(slug.length),
  slug,
  title: slug,
  date: '2026-10-28T00:00:00.000Z',
  timeStart: null,
  timeEnd: null,
  cancelled: false,
  officialBody: null,
  categories: [],
  description: null,
  locationName: null,
  place: { kind: 'unconfirmed', label: 'Location to be confirmed' },
  image: null,
})

const ALL_EVENTS = { href: '/events', label: 'See all events' }
const request: ThisWeekRequest = {
  id: 'b1',
  heading: 'This week in Sprecher East',
  rows: [
    { title: 'Coming up', query: { source: 'all', limit: 3 }, seeAll: thisWeekSeeAll(null) },
    { title: 'Civic and official', query: { source: 'official', limit: 3 }, seeAll: ALL_EVENTS },
    {
      title: 'Family',
      query: { source: 'category', categoryId: '4', limit: 3 },
      seeAll: thisWeekSeeAll({ slug: 'family', title: 'Family' }),
    },
  ],
}

describe('toEventsThisWeekProps (#122)', () => {
  it('keeps the rows with events, in order, each with its "See all" link', () => {
    const props = toEventsThisWeekProps(request, [
      [summary('potluck')],
      [summary('council')],
      [summary('storytime')],
    ])

    expect(props).toEqual({
      id: 'b1',
      heading: 'This week in Sprecher East',
      allEventsHref: '/events',
      rows: [
        { title: 'Coming up', events: [summary('potluck')], seeAll: ALL_EVENTS },
        { title: 'Civic and official', events: [summary('council')], seeAll: ALL_EVENTS },
        {
          title: 'Family',
          events: [summary('storytime')],
          seeAll: { href: '/events/category/family', label: 'See all Family events' },
        },
      ],
    })
  })

  it('hides a row with no events', () => {
    const props = toEventsThisWeekProps(request, [[summary('potluck')], [], [summary('storytime')]])
    expect(props.rows.map(({ title }) => title)).toEqual(['Coming up', 'Family'])
  })

  it('has no rows when every row is empty, so the strip shows its empty state', () => {
    expect(toEventsThisWeekProps(request, [[], [], []]).rows).toEqual([])
    expect(toEventsThisWeekProps({ ...request, rows: [] }, []).rows).toEqual([])
  })

  it('falls back to the default heading when the editor cleared it', () => {
    expect(toEventsThisWeekProps({ ...request, heading: '  ' }, []).heading).toBe(
      'This week in Sprecher East',
    )
  })
})

describe('thisWeekSeeAll (#122)', () => {
  it('links a category row to its category’s page', () => {
    expect(thisWeekSeeAll({ slug: 'family', title: 'Family' })).toEqual({
      href: '/events/category/family',
      label: 'See all Family events',
    })
    expect(thisWeekSeeAll({ slug: 'family', title: '' }).label).toBe(
      'See all Untitled category events',
    )
  })

  it('links to /events without a category, or when its slug can’t be a URL', () => {
    expect(thisWeekSeeAll(null)).toEqual(ALL_EVENTS)
    expect(thisWeekSeeAll({ slug: 'Not A Slug', title: 'Family' })).toEqual(ALL_EVENTS)
  })
})
