import { describe, expect, it, vi } from 'vitest'

import type { ThisWeekRequest, ThisWeekRowRequest } from '../domain/thisWeek'
import { fakeEvent, inMemoryEventStore } from '../testing/inMemoryEventStore'
import { findEventsThisWeek } from './findEventsThisWeek'

/**
 * The "this week" strip's rows (#122): each row holds events from today up to the end of the
 * window, soonest first, within its limit; official meetings only in an official row, the chosen
 * category only in a category row. Cancelled events stay. What the store returns for a window is
 * held to the real store by the contract tests.
 */

const TODAY = '2026-06-15T00:00:00.000Z'
const DAY_MS = 86_400_000
const day = (offset: number) => new Date(Date.parse(TODAY) + offset * DAY_MS).toISOString()

const FAMILY = { id: '4', title: 'Family' }

// Today is day 0; with 7 days the window holds days 0 to 6
const events = inMemoryEventStore({
  events: [
    fakeEvent({ id: '1', slug: 'yesterday', date: day(-1), officialBody: 'city' }),
    fakeEvent({ id: '2', slug: 'today', date: day(0) }),
    fakeEvent({ id: '3', slug: 'council', date: day(1), officialBody: 'city' }),
    fakeEvent({
      id: '4',
      slug: 'board-cancelled',
      date: day(2),
      officialBody: 'county',
      cancelled: true,
    }),
    fakeEvent({ id: '5', slug: 'storytime', date: day(3), categories: [FAMILY] }),
    fakeEvent({ id: '6', slug: 'garden', date: day(5) }),
    fakeEvent({ id: '7', slug: 'last-day', date: day(6) }),
    fakeEvent({ id: '8', slug: 'family-next-week', date: day(7), categories: [FAMILY] }),
  ],
})

const row = (title: string, query: ThisWeekRowRequest['query']): ThisWeekRowRequest => ({
  title,
  query,
  category: null,
})
const strip = (rows: ThisWeekRowRequest[], days = 7, today = TODAY) =>
  findEventsThisWeek(events, today, { id: 'b1', heading: 'This week', days, rows })
const slugsByRow = async (rows: ThisWeekRowRequest[], days?: number) =>
  Object.fromEntries(
    (await strip(rows, days)).rows.map(({ title, events: listed }) => [
      title,
      listed.map(({ slug }) => slug),
    ]),
  )

describe('the "this week" strip (#122)', () => {
  it('lists every event in the window, soonest first, within each row’s limit', async () => {
    expect(
      await slugsByRow([
        row('Next three', { source: 'all', limit: 3 }),
        row('All of them', { source: 'all', limit: 6 }),
      ]),
    ).toEqual({
      'Next three': ['today', 'council', 'board-cancelled'],
      'All of them': ['today', 'council', 'board-cancelled', 'storytime', 'garden', 'last-day'],
    })
  })

  it('lists only official meetings in an official row, a cancelled one included', async () => {
    const { rows } = await strip([row('Civic', { source: 'official', limit: 6 })])
    expect(
      rows[0]?.events.map(({ slug, officialBody, cancelled }) => [slug, officialBody, cancelled]),
    ).toEqual([
      ['council', 'city', false],
      ['board-cancelled', 'county', true],
    ])
  })

  it('lists only the chosen category’s events in a category row', async () => {
    expect(
      await slugsByRow([row('Family', { source: 'category', categoryId: FAMILY.id, limit: 6 })]),
    ).toEqual({ Family: ['storytime'] })
  })

  it('hides a row with nothing in the window, and one whose category is gone', async () => {
    expect(
      await slugsByRow([
        row('Coming up', { source: 'all', limit: 1 }),
        row('Civic', { source: 'category', categoryId: '999', limit: 3 }),
        row('Unpicked', null),
      ]),
    ).toEqual({ 'Coming up': ['today'] })
  })

  it('narrows to the days asked for: 1 day is today only', async () => {
    expect(await slugsByRow([row('Today', { source: 'all', limit: 6 })], 1)).toEqual({
      Today: ['today'],
    })
  })

  it('keeps the window and the rows within their bounds, asking nothing for a hidden row', async () => {
    const spy = vi.spyOn(events, 'findInWindow')
    const request: ThisWeekRequest = {
      days: 99,
      rows: [1, 2, 3, 4, 5].map((n) => row(`Row ${n}`, { source: 'all', limit: 1 })),
    }
    await findEventsThisWeek(events, TODAY, {
      ...request,
      rows: [row('Unpicked', null), ...request.rows],
    })

    // At most 4 rows, the hidden one among them, and 31 days at most
    expect(spy).toHaveBeenCalledTimes(3)
    expect(spy).toHaveBeenCalledWith({ from: TODAY, until: day(31), source: 'all', limit: 1 })
  })

  it('gives each row the category it lists, for its link', async () => {
    const family = { slug: 'family', title: 'Family' }
    const { rows } = await strip([
      {
        title: 'Family',
        query: { source: 'category', categoryId: FAMILY.id, limit: 6 },
        category: family,
      },
    ])
    expect(rows).toEqual([
      {
        title: 'Family',
        category: family,
        events: [expect.objectContaining({ slug: 'storytime' })],
      },
    ])
  })

  it('has no rows when nothing falls in the window', async () => {
    expect((await strip([row('Coming up', { source: 'all', limit: 3 })], 7, day(30))).rows).toEqual(
      [],
    )
  })
})
