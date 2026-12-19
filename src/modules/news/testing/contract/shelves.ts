import { describe, expect, it } from 'vitest'

import type { PostListing } from '../../domain/ports'
import type { PostStoreHarness, SeedPost } from '../postStoreContract'
import { DAY, hoursAgo, NEWS_LIST, PAST_NEWS, readAll, slugs, TODAY } from './fixtures'

/**
 * The contract's cases on "Current until" (#1817): the News list holds the posts current on the
 * day it is read, Past news the ones whose day is over, and a past post keeps its address, its
 * place in the sitemap and the links to it.
 */
export function describeShelves(harness: () => PostStoreHarness) {
  const POSTS: SeedPost[] = [
    { slug: 'no-date', publishedAt: hoursAgo(1) },
    { slug: 'ends-today', publishedAt: hoursAgo(2), currentUntil: DAY.today },
    { slug: 'ended-yesterday', publishedAt: hoursAgo(3), currentUntil: DAY.yesterday },
    { slug: 'ends-tomorrow', publishedAt: hoursAgo(4), currentUntil: DAY.tomorrow },
    { slug: 'ended-long-ago', publishedAt: hoursAgo(5), currentUntil: '2026-01-02' },
    { slug: 'past-draft', publishedAt: hoursAgo(6), currentUntil: DAY.yesterday, hidden: 'draft' },
    {
      slug: 'links-to-past',
      publishedAt: hoursAgo(7),
      related: ['ended-yesterday', 'ended-long-ago'],
    },
  ]
  const CURRENT = ['no-date', 'ends-today', 'ends-tomorrow', 'links-to-past']
  const PAST = ['ended-yesterday', 'ended-long-ago']
  const seed = () => harness().seed({ posts: POSTS })

  describe('the News list and Past news', () => {
    it('keeps a post with no date or a day not over on the News list, the rest on Past news', async () => {
      const { store } = await seed()

      expect(slugs(await readAll(store, 12))).toEqual(CURRENT)
      expect(slugs(await readAll(store, 12, PAST_NEWS))).toEqual(PAST)
      expect(await store.countPublished(NEWS_LIST)).toBe(CURRENT.length)
      expect(await store.countPublished(PAST_NEWS)).toBe(PAST.length)
    })

    it('numbers Past news’ pages newest first, with its own totals', async () => {
      const { store } = await seed()

      expect(await store.findPage({ ...PAST_NEWS, page: 1, limit: 1 })).toMatchObject({
        page: 1,
        pageCount: 2,
        total: 2,
        pageSize: 1,
      })
      const last = await store.findPage({ ...PAST_NEWS, page: 2, limit: 1 })
      expect(slugs(last.items)).toEqual(['ended-long-ago'])
      expect(last.nextCursor).toBeNull()
    })

    it.each([1, 2])(
      'loads the rest of Past news, %i at a time, every past post once',
      async (n) => {
        const { store } = await seed()

        expect(slugs(await readAll(store, n, PAST_NEWS))).toEqual(PAST)
      },
    )

    it('moves a post to Past news the day after its day, not before', async () => {
      const { store } = await seed()
      const nextDay = '2026-06-16T00:00:00.000Z'
      const onNextDay = (listing: PostListing): PostListing => ({ ...listing, today: nextDay })

      expect(slugs(await readAll(store, 12, onNextDay(PAST_NEWS)))).toEqual([
        'ends-today',
        'ended-yesterday',
        'ended-long-ago',
      ])
      expect(slugs(await readAll(store, 12, onNextDay(NEWS_LIST)))).toEqual([
        'no-date',
        'ends-tomorrow',
        'links-to-past',
      ])
    })

    it('gives an empty Past news one empty page, with nothing to count', async () => {
      const { store } = await harness().seed({
        posts: [{ slug: 'news', publishedAt: hoursAgo(1) }],
      })

      expect(await store.findPage({ ...PAST_NEWS, page: 1, limit: 12 })).toEqual({
        items: [],
        page: 1,
        pageCount: 1,
        total: 0,
        pageSize: 12,
        nextCursor: null,
      })
      expect(await store.countPublished(PAST_NEWS)).toBe(0)
    })

    it('says on each card the last day a post is current, or none', async () => {
      const { store } = await seed()
      const { items } = await store.findPage({ ...NEWS_LIST, page: 1, limit: 12 })

      expect(items.map(({ slug, currentUntil }) => [slug, currentUntil])).toEqual([
        ['no-date', null],
        ['ends-today', DAY.today],
        ['ends-tomorrow', DAY.tomorrow],
        ['links-to-past', null],
      ])
    })
  })

  describe('a past post elsewhere', () => {
    it('is left out of the latest posts', async () => {
      const { store } = await seed()

      expect(slugs(await store.findLatest({ today: TODAY, limit: 12 }))).toEqual(CURRENT)
    })

    it('still opens at its address, with its day', async () => {
      const { store } = await seed()

      expect(await store.getBySlug('ended-yesterday')).toMatchObject({
        slug: 'ended-yesterday',
        currentUntil: DAY.yesterday,
      })
    })

    it('stays in the sitemap and in the related posts that name it', async () => {
      const { store } = await seed()

      expect(slugs(await store.listSlugs()).sort()).toEqual([...CURRENT, ...PAST].sort())
      expect(slugs((await store.getBySlug('links-to-past'))?.relatedPosts ?? [])).toEqual(PAST)
    })
  })
}
