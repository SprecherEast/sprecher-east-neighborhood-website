import { describe, expect, it } from 'vitest'

import type { EventScope } from '../../domain/scope'
import type { EventStoreHarness } from '../eventStoreContract'
import { day, inOrder, readAll, SHUFFLED, slugs, TODAY } from './fixtures'

/** The contract's cases on paging, one event by its address, and the filter row's categories. */
export function describePagingAndLookups(harness: () => EventStoreHarness) {
  describe('paging', () => {
    it('numbers pages of `limit` events, with the totals', async () => {
      const { store } = await harness().seed({ events: SHUFFLED })
      const listing = { scope: 'upcoming', today: TODAY } as const
      const first = await store.findPage({ ...listing, page: 1, limit: 2 })
      const last = await store.findPage({ ...listing, page: 3, limit: 2 })

      expect(first).toMatchObject({ page: 1, totalPages: 3, totalDocs: 6, limit: 2 })
      expect(first.docs).toHaveLength(2)
      expect(first.nextCursor).not.toBeNull()
      expect(last).toMatchObject({ page: 3, totalPages: 3, totalDocs: 6, limit: 2 })
      expect(last.docs).toHaveLength(2)
      expect(last.nextCursor).toBeNull()
    })

    it('gives an empty listing one empty page', async () => {
      const { store } = await harness().seed({ events: [] })

      expect(await store.findPage({ scope: 'past', today: TODAY, page: 1, limit: 9 })).toEqual({
        docs: [],
        page: 1,
        totalPages: 1,
        totalDocs: 0,
        limit: 9,
        nextCursor: null,
      })
    })

    it('gives a page past the last one empty, with the totals', async () => {
      const { store } = await harness().seed({ events: SHUFFLED })

      expect(await store.findPage({ scope: 'upcoming', today: TODAY, page: 9, limit: 2 })).toEqual({
        docs: [],
        page: 9,
        totalPages: 3,
        totalDocs: 6,
        limit: 2,
        nextCursor: null,
      })
    })

    it.each<[EventScope, number]>([
      ['upcoming', 2],
      ['past', 1],
    ])(
      'loads the rest of the %s listing from each bookmark, every event once',
      async (scope, limit) => {
        const { store, eventIds } = await harness().seed({ events: SHUFFLED })
        const inScope = SHUFFLED.filter(({ date }) => (scope === 'upcoming') === date >= TODAY)

        expect(slugs(await readAll(store, { scope, today: TODAY }, limit))).toEqual(
          inOrder(inScope, eventIds, scope),
        )
      },
    )

    it('keeps a category across pages', async () => {
      const events = SHUFFLED.map((event, index) =>
        index % 2 === 0 ? { ...event, categories: ['civic'] } : event,
      )
      const { store, eventIds, categoryIds } = await harness().seed({
        events,
        categories: [{ key: 'civic', title: 'Civic' }],
      })
      const civic = events.filter(
        ({ date, categories }) => date >= TODAY && categories?.includes('civic'),
      )
      const listing = { scope: 'upcoming', today: TODAY, categoryId: categoryIds.civic } as const

      expect(slugs(await readAll(store, listing, 1))).toEqual(inOrder(civic, eventIds, 'upcoming'))
    })
  })

  describe('one event and its address', () => {
    it('finds an event by its slug, and nothing for a slug no event has', async () => {
      const { store, eventIds } = await harness().seed({ events: SHUFFLED })

      expect(await store.getBySlug('tomorrow')).toMatchObject({
        id: eventIds.tomorrow,
        slug: 'tomorrow',
        date: day(1),
      })
      expect(await store.getBySlug('no-such-event')).toBeNull()
    })

    it('lists every event’s slug and last edit', async () => {
      const { store } = await harness().seed({ events: SHUFFLED })
      const entries = await store.listSlugs()

      expect(entries.map(({ slug }) => slug).sort()).toEqual(slugs(SHUFFLED).sort())
      for (const { updatedAt } of entries) expect(Number.isNaN(Date.parse(updatedAt))).toBe(false)
    })
  })

  describe('the filter row’s categories', () => {
    const CATEGORIES = [
      { key: 'civic', title: 'Civic' },
      { key: 'parks', title: 'Parks' },
    ]

    it('finds categories by id, and a category’s id by its slug', async () => {
      const { store, categoryIds } = await harness().seed({ events: [], categories: CATEGORIES })
      const found = await store.findCategories([categoryIds.parks ?? 0, 999_999])

      expect(found).toEqual([{ id: categoryIds.parks, slug: 'parks', title: 'Parks' }])
      expect(await store.findCategoryIdBySlug('civic')).toBe(categoryIds.civic)
      expect(await store.findCategoryIdBySlug('no-such-category')).toBeNull()
    })

    it('gives each event in a listing as its category ids, in one category when asked', async () => {
      const { store, categoryIds } = await harness().seed({
        categories: CATEGORIES,
        events: [
          { slug: 'both', date: day(1), categories: ['civic', 'parks'] },
          { slug: 'none', date: day(2) },
          { slug: 'parks-only', date: day(-2), categories: ['parks'] },
        ],
      })
      const { civic = 0, parks = 0 } = categoryIds
      const sorted = (lists: number[][]) => lists.map((ids) => [...ids].sort()).sort()

      expect(sorted(await store.listCategoryIds({ scope: 'upcoming', today: TODAY }))).toEqual(
        sorted([[civic, parks], []]),
      )
      expect(await store.listCategoryIds({ scope: 'past', today: TODAY })).toEqual([[parks]])
      expect(
        await store.listCategoryIds({ scope: 'upcoming', today: TODAY, categoryId: civic }),
      ).toHaveLength(1)
    })
  })
}
