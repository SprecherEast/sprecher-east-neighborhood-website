import { describe, expect, it } from 'vitest'

import type { ThisWeekEvents } from '../domain/thisWeek'
import type { EventSummary } from '../domain/types'
import { thisWeekSeeAll, toEventsThisWeekProps } from './thisWeekProps'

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

describe('toEventsThisWeekProps (#122, #1827)', () => {
  it('draws each row with its "See all" link, and links the empty state to every event', () => {
    const strip: ThisWeekEvents = {
      id: 'b1',
      heading: 'This week in Sprecher East',
      rows: [
        { title: 'Coming up', category: null, events: [summary('potluck')] },
        {
          title: 'Family',
          category: { slug: 'family', title: 'Family' },
          events: [summary('storytime')],
        },
      ],
    }

    expect(toEventsThisWeekProps(strip)).toEqual({
      id: 'b1',
      heading: 'This week in Sprecher East',
      allEventsHref: '/events',
      rows: [
        { title: 'Coming up', events: [summary('potluck')], seeAll: ALL_EVENTS },
        {
          title: 'Family',
          events: [summary('storytime')],
          seeAll: { href: '/events/category/family', label: 'See all Family events' },
        },
      ],
    })
  })

  it('keeps a strip without an id or rows as it is', () => {
    expect(toEventsThisWeekProps({ heading: 'This week', rows: [] })).toEqual({
      heading: 'This week',
      rows: [],
      allEventsHref: '/events',
    })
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
