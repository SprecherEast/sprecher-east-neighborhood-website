import { describe, expect, it, vi } from 'vitest'

import { startOfToday } from '@/platform/lib/timezone'

import type { EventScope } from '../../domain/scope'
import type { EventStoreHarness, SeedEvent } from '../eventStoreContract'
import { day, inOrder, SHUFFLED, slugs, TODAY } from './fixtures'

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
      for (const source of ['all', 'official'] as const) {
        expect(slugs(await store.findInWindow(TODAY, day(7), source, 6))).toEqual(['fair'])
      }
      const civic = categoryIds.civic
      expect(slugs(await store.findInWindow(TODAY, day(7), 'category', 6, civic))).toEqual(['fair'])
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
    it('keeps an event dated today upcoming, and one dated yesterday past', async () => {
      const { store } = await harness().seed({ events: SHUFFLED })
      const upcoming = await store.findPage({ scope: 'upcoming', today: TODAY, page: 1, limit: 1 })
      const past = await store.findPage({ scope: 'past', today: TODAY, page: 1, limit: 1 })

      expect(slugs(upcoming.docs)).toEqual(['today'])
      expect(slugs(past.docs)).toEqual(['yesterday'])
    })

    it('keeps today’s event upcoming until midnight in Madison, not midnight UTC', async () => {
      // 10:30 PM on June 15 in Madison is already June 16 in UTC
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-06-16T03:30:00.000Z'))
      const today = startOfToday()
      vi.useRealTimers()
      const { store } = await harness().seed({ events: SHUFFLED })

      expect(today).toBe(TODAY)
      const [first] = (await store.findPage({ scope: 'upcoming', today, page: 1, limit: 1 })).docs
      expect(first?.slug).toBe('today')
    })

    it('holds a window from its first day up to, not including, its end', async () => {
      const { store, eventIds } = await harness().seed({ events: SHUFFLED })
      const sameDay = inOrder(
        SHUFFLED.filter(({ date }) => date === day(3)),
        eventIds,
        'upcoming',
      )

      expect(slugs(await store.findInWindow(TODAY, day(10), 'all', 6))).toEqual([
        'today',
        'tomorrow',
        ...sameDay,
      ])
      expect(slugs(await store.findInWindow(day(1), day(3), 'all', 6))).toEqual(['tomorrow'])
      expect(slugs(await store.findInWindow(TODAY, day(10), 'all', 2))).toEqual([
        'today',
        'tomorrow',
      ])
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
      const window = [TODAY, day(7)] as const

      expect(slugs(await store.findInWindow(...window, 'official', 6))).toEqual([
        'council',
        'board',
      ])
      expect(slugs(await store.findInWindow(...window, 'category', 6, categoryIds.family))).toEqual(
        ['storytime'],
      )
      expect(await store.findInWindow(...window, 'category', 6)).toEqual([])
      expect(await store.findInWindow(...window, 'category', 6, 999_999)).toEqual([])
    })
  })
}
