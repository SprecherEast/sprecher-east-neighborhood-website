import { describe, expect, it, vi } from 'vitest'

import type { ThisWeekRequest } from '../domain/thisWeek'

/**
 * The composition root (#1827): it reads today in the site timezone and hands it to every use
 * case, and turns the "this week" strip's rows into the screen's props. The store holds an event
 * yesterday and one today, so a use case asked as of another day would list them differently.
 */

const TODAY = vi.hoisted(() => '2026-06-15T00:00:00.000Z')
vi.mock('@/platform/lib/timezone', () => ({ startOfToday: () => TODAY }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }) }))

const FAMILY = { id: '4', slug: 'family', title: 'Family' }
const REQUEST: ThisWeekRequest = {
  id: 'b1',
  heading: 'This week',
  days: 7,
  rows: [
    { title: 'Coming up', query: { source: 'all', limit: 3 }, category: null },
    {
      title: 'Family',
      query: { source: 'category', categoryId: FAMILY.id, limit: 3 },
      category: { slug: FAMILY.slug, title: FAMILY.title },
    },
  ],
}

vi.mock('../data/adapter', async () => {
  const { fakeEvent, inMemoryEventStore } = await import('./inMemoryEventStore')
  const { inMemoryCategoryStore } = await import('@/platform/lib/testing/inMemoryCategoryStore')
  const family = [{ id: FAMILY.id, title: FAMILY.title }]
  const events = inMemoryEventStore({
    events: [
      fakeEvent({ id: '1', slug: 'yesterday', date: '2026-06-14T00:00:00.000Z' }),
      fakeEvent({ id: '2', slug: 'today', date: TODAY, categories: family }),
    ],
  })
  return {
    eventsAdapter: {
      events,
      preview: events,
      categories: inMemoryCategoryStore([FAMILY]),
      toThisWeekRequest: () => REQUEST,
    },
  }
})

const {
  findEventAddress,
  findEventFilterMenu,
  findEventPage,
  findEventsThisWeek,
  findUpcomingEvents,
} = await import('../server')

const slugs = (items: readonly { slug: string }[]) => items.map(({ slug }) => slug)

describe('the Events composition root (#1827)', () => {
  it('asks every listing as of today in the site timezone', async () => {
    expect(slugs((await findEventPage('upcoming', 1)).items)).toEqual(['today'])
    expect(slugs((await findEventPage('past', 1)).items)).toEqual(['yesterday'])
    expect(slugs(await findUpcomingEvents())).toEqual(['today'])
    expect((await findEventFilterMenu()).all).toEqual({ upcoming: 1, past: 1 })
  })

  it('draws the "this week" strip from its rows, with each row’s "See all" link', async () => {
    const props = await findEventsThisWeek({ heading: 'This week', days: 7, rows: [] })

    expect(props).toMatchObject({ id: 'b1', heading: 'This week', allEventsHref: '/events' })
    expect(props.rows.map(({ title, events, seeAll }) => [title, slugs(events), seeAll])).toEqual([
      ['Coming up', ['today'], { href: '/events', label: 'See all events' }],
      ['Family', ['today'], { href: '/events/category/family', label: 'See all Family events' }],
    ])
  })

  it('gives the address of an event by its id, and none for an id no event has (#1919)', async () => {
    expect(await findEventAddress('2')).toBe('/events/today')
    expect(await findEventAddress('99')).toBeNull()
  })
})
