import { describe, expect, it, vi } from 'vitest'

import { startOfToday } from '@/platform/lib/timezone'

import type { EventScope } from '../../domain/scope'
import type { EventStoreHarness, SeedEvent } from '../eventStoreContract'
import { day, inOrder, midnight, SHUFFLED, slugs, TODAY } from './fixtures'

/** The contract's cases on what a store holds, in what order, and on which dates. */
export function describeListings(harness: () => EventStoreHarness) {
  describe('holds only events a visitor may see', () => {
    const EVENTS: SeedEvent[] = [
      { slug: 'fair', date: day(1), categories: ['civic'], officialBody: 'city' },
      {
        slug: 'fair-draft',
        date: day(1),
        categories: ['civic'],
        officialBody: 'city',
        hidden: true,
      },
      { slug: 'old-draft', date: day(-1), categories: ['parks'], hidden: true },
    ]
    const CATEGORIES = [
      { key: 'civic', title: 'Civic' },
      { key: 'parks', title: 'Parks' },
    ]

    it('in every listing, count and row', async () => {
      const { store, categoryIds } = await harness().seed({
        events: EVENTS,
        categories: CATEGORIES,
      })
      const upcoming = await store.findPage({ scope: 'upcoming', today: TODAY, page: 1, limit: 9 })
      const past = await store.findPage({ scope: 'past', today: TODAY, page: 1, limit: 9 })

      expect(slugs(upcoming.docs)).toEqual(['fair'])
      expect(upcoming.totalDocs).toBe(1)
      expect(past.docs).toEqual([])
      expect(past.totalDocs).toBe(0)
      expect(slugs(await store.findUpcoming({ today: TODAY, limit: 9 }))).toEqual(['fair'])
      const week = { from: TODAY, until: midnight(7), limit: 6 }
      for (const source of ['all', 'official'] as const) {
        expect(slugs(await store.findInWindow({ ...week, source }))).toEqual(['fair'])
      }
      const civic = { source: 'category', categoryId: categoryIds.civic ?? 0 } as const
      expect(slugs(await store.findInWindow({ ...week, ...civic }))).toEqual(['fair'])
    })

    it('by slug, in the sitemap and in the filter row’s counts', async () => {
      const { store, categoryIds } = await harness().seed({
        events: EVENTS,
        categories: CATEGORIES,
      })

      expect(await store.getBySlug('fair-draft')).toBeNull()
      expect((await store.getBySlug('fair'))?.slug).toBe('fair')
      expect((await store.listSlugs()).map(({ slug }) => slug)).toEqual(['fair'])
      expect(await store.listCategoryIds({ scope: 'upcoming', today: TODAY })).toEqual([
        [categoryIds.civic],
      ])
      expect(await store.listCategoryIds({ scope: 'past', today: TODAY })).toEqual([])
    })

    it('as published, when a published event has a newer edit not yet published', async () => {
      const { store } = await harness().seed({
        events: [
          {
            slug: 'fair',
            date: day(1),
            unpublishedEdit: { title: 'Fair moved to last week', date: day(-7) },
          },
        ],
      })
      const page = (scope: EventScope) => store.findPage({ scope, today: TODAY, page: 1, limit: 9 })

      expect((await page('upcoming')).docs.map(({ title, date }) => [title, date])).toEqual([
        ['fair', day(1)],
      ])
      expect((await page('past')).totalDocs).toBe(0)
      expect((await store.findUpcoming({ today: TODAY, limit: 3 }))[0]?.title).toBe('fair')
      const week = { from: TODAY, until: midnight(7), source: 'all', limit: 6 } as const
      expect(slugs(await store.findInWindow(week))).toEqual(['fair'])
      expect(await store.getBySlug('fair')).toMatchObject({ title: 'fair', date: day(1) })
      expect((await store.listSlugs()).map(({ slug }) => slug)).toEqual(['fair'])
    })

    it('and keeps a cancelled one everywhere, marked as cancelled', async () => {
      const { store } = await harness().seed({
        events: [
          { slug: 'picnic-called-off', date: day(2), cancelled: true },
          { slug: 'picnic', date: day(3) },
        ],
      })
      const page = await store.findPage({ scope: 'upcoming', today: TODAY, page: 1, limit: 9 })

      expect(page.docs.map(({ slug, cancelled }) => [slug, cancelled])).toEqual([
        ['picnic-called-off', true],
        ['picnic', false],
      ])
      expect(page.totalDocs).toBe(2)
      expect((await store.findUpcoming({ today: TODAY, limit: 3 }))[0]?.cancelled).toBe(true)
      expect((await store.getBySlug('picnic-called-off'))?.cancelled).toBe(true)
    })

    it('with its official body and its categories', async () => {
      const { store, categoryIds } = await harness().seed({
        events: EVENTS,
        categories: CATEGORIES,
      })
      const [fair] = await store.findUpcoming({ today: TODAY, limit: 1 })

      expect(fair).toMatchObject({
        officialBody: 'city',
        categories: [{ id: categoryIds.civic, title: 'Civic' }],
      })
    })
  })

  describe('order', () => {
    it.each<EventScope>(['upcoming', 'past'])(
      'runs the %s listing by date, then id, in its direction',
      async (scope) => {
        const { store, eventIds } = await harness().seed({ events: SHUFFLED })
        const inScope = SHUFFLED.filter(({ date }) => (scope === 'upcoming') === date >= TODAY)
        const page = await store.findPage({ scope, today: TODAY, page: 1, limit: 12 })

        expect(slugs(page.docs)).toEqual(inOrder(inScope, eventIds, scope))
      },
    )

    it('runs upcoming soonest first, past most recent first', async () => {
      const { store } = await harness().seed({ events: SHUFFLED })
      const upcoming = await store.findPage({ scope: 'upcoming', today: TODAY, page: 1, limit: 2 })
      const past = await store.findPage({ scope: 'past', today: TODAY, page: 1, limit: 1 })

      expect(slugs(upcoming.docs)).toEqual(['today', 'tomorrow'])
      expect(slugs(past.docs)).toEqual(['yesterday'])
    })

    it('lists the next upcoming events soonest first, leaving one out', async () => {
      const { store, eventIds } = await harness().seed({ events: SHUFFLED })
      const next = await store.findUpcoming({ today: TODAY, limit: 3, excludeId: eventIds.today })
      const sameDay = inOrder(
        SHUFFLED.filter(({ date }) => date === day(3)),
        eventIds,
        'upcoming',
      )

      expect(slugs(next)).toEqual(['tomorrow', ...sameDay.slice(0, 2)])
    })
  })

  describe('dates and the site timezone', () => {
    it('keeps an event dated today upcoming, even exactly at the cut-off, and yesterday’s past', async () => {
      // One event exactly on the cut-off: today's date at midnight UTC, as an import may save it
      const events = [...SHUFFLED, { slug: 'today-at-midnight', date: midnight(0) }]
      const { store } = await harness().seed({ events })
      const upcoming = await store.findPage({ scope: 'upcoming', today: TODAY, page: 1, limit: 2 })
      const past = await store.findPage({ scope: 'past', today: TODAY, page: 1, limit: 9 })

      expect(slugs(upcoming.docs)).toEqual(['today-at-midnight', 'today'])
      expect(upcoming.totalDocs).toBe(7)
      expect(slugs(past.docs)[0]).toBe('yesterday')
      expect(past.totalDocs).toBe(3)
    })

    it('keeps today’s event upcoming until midnight in Madison, not midnight UTC', async () => {
      // 10:30 PM on June 15 in Madison is already June 16 in UTC
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-06-16T03:30:00.000Z'))
      const today = startOfToday()
      vi.useRealTimers()
      const { store } = await harness().seed({ events: SHUFFLED })

      expect(today).toBe(TODAY)
      const first = async (scope: EventScope, on: string) =>
        (await store.findPage({ scope, today: on, page: 1, limit: 1 })).docs[0]?.slug
      expect(await first('upcoming', today)).toBe('today')
      expect(await first('past', today)).toBe('yesterday')

      // Half an hour after midnight in Madison, today's event has passed
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-06-16T05:30:00.000Z'))
      const tomorrow = startOfToday()
      vi.useRealTimers()
      expect(await first('upcoming', tomorrow)).toBe('tomorrow')
      expect(await first('past', tomorrow)).toBe('today')
    })

    it('holds a window from its first day up to, not including, its end', async () => {
      // Two events exactly on a bound: day 3 and day 10 at midnight UTC, as an import may save them
      const onBounds = [
        { slug: 'day-three-at-midnight', date: midnight(3) },
        { slug: 'day-ten-at-midnight', date: midnight(10) },
      ]
      const { store, eventIds } = await harness().seed({ events: [...SHUFFLED, ...onBounds] })
      const sameDay = inOrder(
        SHUFFLED.filter(({ date }) => date === day(3)),
        eventIds,
        'upcoming',
      )

      const window = (from: number, until: number, limit = 9) =>
        store.findInWindow({ from: midnight(from), until: midnight(until), source: 'all', limit })

      // Day 10 is the end day, so neither of its events is in; day 3's are, at midnight or noon
      expect(slugs(await window(0, 10))).toEqual([
        'today',
        'tomorrow',
        'day-three-at-midnight',
        ...sameDay,
      ])
      // An event exactly on the end is out, and one exactly on the start is in
      expect(slugs(await window(1, 3))).toEqual(['tomorrow'])
      expect(slugs(await window(3, 4))).toEqual(['day-three-at-midnight', ...sameDay])
      expect(slugs(await window(0, 10, 2))).toEqual(['today', 'tomorrow'])
    })

    it('lists official meetings, or one category, in a window', async () => {
      const { store, categoryIds } = await harness().seed({
        categories: [{ key: 'family', title: 'Family' }],
        events: [
          { slug: 'council', date: day(1), officialBody: 'city' },
          { slug: 'board', date: day(2), officialBody: 'county', cancelled: true },
          { slug: 'storytime', date: day(2), categories: ['family'] },
          { slug: 'garden', date: day(3) },
        ],
      })
      const week = { from: TODAY, until: midnight(7), limit: 6 }
      const inCategory = (categoryId: number) =>
        store.findInWindow({ ...week, source: 'category', categoryId })

      expect(slugs(await store.findInWindow({ ...week, source: 'official' }))).toEqual([
        'council',
        'board',
      ])
      expect(slugs(await inCategory(categoryIds.family ?? 0))).toEqual(['storytime'])
      expect(await inCategory(999_999)).toEqual([])
    })
  })
}
