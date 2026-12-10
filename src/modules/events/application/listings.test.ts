import { describe, expect, it, vi } from 'vitest'

import { inMemoryCategoryStore } from '@/platform/lib/testing/inMemoryCategoryStore'

import { toEventBookmark } from '../domain/bookmark'
import { fakeEvent, inMemoryEventStore } from '../testing/inMemoryEventStore'
import { findEventCategory, findEventCategoryId, findEventFilterMenu } from './findEventFilterMenu'
import { findEventPage } from './findEventPage'
import { findEventsAfter } from './findEventsAfter'
import { findUpcomingEvents } from './findUpcomingEvents'

/**
 * The listings' use cases on the in-memory store: each asks as of today in the site timezone,
 * with the listing's page size, and the filter row and its lookups refuse a malformed slug before
 * any read. The store's own behavior is held to the real one by the contract tests.
 */

const TODAY = '2026-06-15T00:00:00.000Z'
const DAY_MS = 86_400_000
const day = (offset: number) => new Date(Date.parse(TODAY) + offset * DAY_MS).toISOString()
const CIVIC = { id: '3', slug: 'civic', title: 'Civic' }

// 14 upcoming events (12 a page) and 10 past ones (9 a page), every other one civic
// The content base's categories: Civic, and one no event is filed under
const categories = inMemoryCategoryStore([CIVIC, { id: '7', slug: 'unused', title: 'Unused' }])
const events = inMemoryEventStore({
  events: [...Array(14).keys()]
    .map((n) => day(n))
    .concat([...Array(10).keys()].map((n) => day(-1 - n)))
    .map((date, index) =>
      fakeEvent({
        id: String(index + 1),
        slug: `event-${index + 1}`,
        date,
        categories: index % 2 === 0 ? [{ id: CIVIC.id, title: CIVIC.title }] : [],
      }),
    ),
})

/** Runs `read` with the clock at noon on TODAY in Madison. */
async function onToday<T>(read: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-06-15T17:00:00.000Z'))
  try {
    return await read()
  } finally {
    vi.useRealTimers()
  }
}

describe('the listings (#122, #125)', () => {
  it('give a numbered page as of today, at the listing’s page size', async () => {
    const upcoming = await onToday(() => findEventPage(events, 'upcoming', 1))
    const past = await onToday(() => findEventPage(events, 'past', 2))

    expect(upcoming).toMatchObject({ page: 1, pageSize: 12, total: 14, pageCount: 2 })
    expect(upcoming.items[0]?.date).toBe(TODAY)
    expect(past).toMatchObject({ page: 2, pageSize: 9, total: 10 })
    expect(past.items.map(({ date }) => date)).toEqual([day(-10)])
  })

  it('keep a category’s filter on a page and after a bookmark', async () => {
    const civic = { ...CIVIC, counts: { upcoming: 7, past: 5 } }
    const first = await onToday(() => findEventPage(events, 'past', 1, civic))
    expect(first.total).toBe(5)

    // "Load more" after the first civic event on screen
    const [shown] = first.items
    const after = toEventBookmark(`${shown?.date}|${shown?.id}`)
    if (!after) throw new Error('The first event should make a bookmark')
    const more = await onToday(() => findEventsAfter(events, 'past', after, CIVIC.id))
    expect(more.items).toEqual(first.items.slice(1))
    expect(more).toMatchObject({ nextCursor: null, total: 5 })
  })

  it('load what follows a bookmark, page-size events at a time', async () => {
    const first = await onToday(() => findEventPage(events, 'upcoming', 1))
    const after = toEventBookmark(first.nextCursor)
    if (!after) throw new Error('Page 1 should have a bookmark')

    const more = await onToday(() => findEventsAfter(events, 'upcoming', after))
    expect(more.items.map(({ date }) => date)).toEqual([day(12), day(13)])
    expect(more.total).toBe(14)
  })

  it('give the sidebar the next three upcoming events, leaving out the one shown', async () => {
    const next = await onToday(() => findUpcomingEvents(events, { excludeId: '1' }))
    expect(next.map(({ id }) => id)).toEqual(['2', '3', '4'])
  })
})

describe('the filter row (#122)', () => {
  it('offers the categories with events, with every count', async () => {
    expect(await onToday(() => findEventFilterMenu(events, categories))).toEqual({
      all: { upcoming: 14, past: 10 },
      categories: [{ ...CIVIC, counts: { upcoming: 7, past: 5 } }],
    })
  })

  it('finds a filter by its slug, refusing a malformed one before reading the menu', async () => {
    const menu = vi.fn(() => onToday(() => findEventFilterMenu(events, categories)))

    expect(await findEventCategory(menu, 'civic')).toMatchObject({ id: CIVIC.id })
    expect(await findEventCategory(menu, 'unused')).toBeNull()
    expect(menu).toHaveBeenCalledTimes(2)
    expect(await findEventCategory(menu, 'Civic; drop')).toBeNull()
    expect(menu).toHaveBeenCalledTimes(2)
  })

  it('looks a category’s id up by slug, refusing a malformed one before any read', async () => {
    const lookup = vi.spyOn(categories, 'findIdBySlug')

    expect(await findEventCategoryId(categories, 'civic')).toBe(CIVIC.id)
    expect(await findEventCategoryId(categories, 'family')).toBeNull()
    expect(await findEventCategoryId(categories, { in: [3] })).toBeNull()
    expect(lookup).toHaveBeenCalledTimes(2)
  })
})
