import { describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { EventScope } from '../../domain/scope'
import type { EventStoreHarness } from '../eventStoreContract'
import { day, inOrder, midnight, readAll, SHUFFLED, slugs, TODAY } from './fixtures'

/** The contract's cases on paging, one event by its address, and the filter row's categories. */
export function describePagingAndLookups(harness: () => EventStoreHarness) {
  describe('paging', () => {
    it('numbers pages of `limit` events, with the totals', async () => {
      const { store } = await harness().seed({ events: SHUFFLED })
      const listing = { scope: 'upcoming', today: TODAY } as const
      const first = await store.findPage({ ...listing, page: 1, limit: 2 })
      const last = await store.findPage({ ...listing, page: 3, limit: 2 })

      expect(first).toMatchObject({ page: 1, pageCount: 3, total: 6, pageSize: 2 })
      expect(first.items).toHaveLength(2)
      expect(first.nextCursor).not.toBeNull()
      expect(last).toMatchObject({ page: 3, pageCount: 3, total: 6, pageSize: 2 })
      expect(last.items).toHaveLength(2)
      expect(last.nextCursor).toBeNull()
    })

    it('gives an empty listing one empty page', async () => {
      const { store } = await harness().seed({ events: [] })

      expect(await store.findPage({ scope: 'past', today: TODAY, page: 1, limit: 9 })).toEqual({
        items: [],
        page: 1,
        pageCount: 1,
        total: 0,
        pageSize: 9,
        nextCursor: null,
      })
    })

    it('gives a page past the last one empty, with the totals', async () => {
      const { store } = await harness().seed({ events: SHUFFLED })

      expect(await store.findPage({ scope: 'upcoming', today: TODAY, page: 9, limit: 2 })).toEqual({
        items: [],
        page: 9,
        pageCount: 3,
        total: 6,
        pageSize: 2,
        nextCursor: null,
      })
    })

    it.each<[EventScope, number]>([
      ['upcoming', 2],
      ['past', 1],
    ])(
      'loads the rest of the %s listing from each bookmark, every event once',
      async (scope, limit) => {
        const { store } = await harness().seed({ events: SHUFFLED })
        const inScope = SHUFFLED.filter(({ date }) => (scope === 'upcoming') === date >= TODAY)

        expect(slugs(await readAll(store, { scope, today: TODAY }, limit))).toEqual(
          inOrder(inScope, scope),
        )
      },
    )

    it('keeps a category across pages', async () => {
      const events = SHUFFLED.map((event, index) =>
        index % 2 === 0 ? { ...event, categories: ['civic'] } : event,
      )
      const { store, categoryIds } = await harness().seed({
        events,
        categories: [{ key: 'civic', title: 'Civic' }],
      })
      const civic = events.filter(
        ({ date, categories }) => date >= TODAY && categories?.includes('civic'),
      )
      const listing = { scope: 'upcoming', today: TODAY, categoryId: categoryIds.civic } as const

      expect(slugs(await readAll(store, listing, 1))).toEqual(inOrder(civic, 'upcoming'))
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

    it('gives the slug of an event by its id', async () => {
      const { store, eventIds } = await harness().seed({ events: SHUFFLED })

      expect(await store.findSlug(eventIds.tomorrow ?? '')).toBe('tomorrow')
    })

    // Ids are opaque text: one the store never gave names nothing, and is no error (#1826)
    it.each(['not-an-id', '', '-1', '1.5', '999999'])(
      'gives nothing for the id %j, which the store never gave',
      async (id) => {
        const { store } = await harness().seed({ events: SHUFFLED })

        expect(await store.findSlug(id)).toBeNull()
      },
    )

    it('gives nothing for a draft or a deleted event, so a redirect reveals neither', async () => {
      const { store, eventIds, remove } = await harness().seed({
        events: [
          { slug: 'draft', date: day(1), hidden: true },
          { slug: 'gone', date: day(2) },
          { slug: 'kept', date: day(3) },
        ],
      })
      await remove('gone')

      expect(await store.findSlug(eventIds.draft ?? '')).toBeNull()
      expect(await store.findSlug(eventIds.gone ?? '')).toBeNull()
      expect(await store.findSlug(eventIds.kept ?? '')).toBe('kept')
    })

    it('lists every event’s slug and last edit', async () => {
      const { store } = await harness().seed({ events: SHUFFLED })
      const entries = await store.listSlugs()

      expect(entries.map(({ slug }) => slug).sort()).toEqual(slugs(SHUFFLED).sort())
      for (const { updatedAt } of entries) expect(Number.isNaN(Date.parse(updatedAt))).toBe(false)
    })
  })

  describe('each event’s categories, for the filter row', () => {
    const CATEGORIES = [
      { key: 'civic', title: 'Civic' },
      { key: 'parks', title: 'Parks' },
    ]

    it('gives each event in a listing as its category ids, in one category when asked', async () => {
      const { store, categoryIds } = await harness().seed({
        categories: CATEGORIES,
        events: [
          { slug: 'both', date: day(1), categories: ['civic', 'parks'] },
          { slug: 'none', date: day(2) },
          { slug: 'parks-only', date: day(-2), categories: ['parks'] },
        ],
      })
      const { civic = '', parks = '' } = categoryIds
      const sorted = (lists: ItemId[][]) => lists.map((ids) => [...ids].sort()).sort()

      expect(sorted(await store.listCategoryIds({ scope: 'upcoming', today: TODAY }))).toEqual(
        sorted([[civic, parks], []]),
      )
      expect(await store.listCategoryIds({ scope: 'past', today: TODAY })).toEqual([[parks]])
      expect(
        await store.listCategoryIds({ scope: 'upcoming', today: TODAY, categoryId: civic }),
      ).toHaveLength(1)
    })
  })

  describe('an id the store never gave (#1826)', () => {
    // Ids are opaque text: one that is no id of this store names nothing, and is no error
    const NOT_IDS = ['not-an-id', '', '-1', '1.5', '999999']

    it.each(NOT_IDS)('lists no event in the category %j', async (categoryId) => {
      const { store } = await harness().seed({
        categories: [{ key: 'civic', title: 'Civic' }],
        events: [
          { slug: 'fair', date: day(1), categories: ['civic'] },
          { slug: 'picnic', date: day(2) },
        ],
      })
      const listing = { scope: 'upcoming', today: TODAY, categoryId } as const
      const week = {
        from: TODAY,
        until: midnight(7),
        source: 'category',
        categoryId,
        limit: 6,
      } as const

      expect(await store.findPage({ ...listing, page: 1, limit: 9 })).toMatchObject({
        items: [],
        total: 0,
        nextCursor: null,
      })
      expect(await store.listCategoryIds(listing)).toEqual([])
      expect(await store.findInWindow(week)).toEqual([])
    })

    it.each(NOT_IDS)('leaves out no upcoming event for %j', async (excludeId) => {
      const { store } = await harness().seed({ events: SHUFFLED })

      expect(slugs(await store.findUpcoming({ today: TODAY, limit: 2, excludeId }))).toEqual([
        'today',
        'tomorrow',
      ])
    })
  })
}
