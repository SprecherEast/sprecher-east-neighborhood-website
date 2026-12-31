import { describe, expect, it } from 'vitest'

import { toPostBookmark } from '../../domain/bookmark'
import type { PostStoreHarness, SeedPost } from '../postStoreContract'
import {
  bookmarkAt,
  hoursAgo,
  inOrder,
  NEWS_LIST,
  readAll,
  SHUFFLED,
  slugs,
  TODAY,
} from './fixtures'

/** The contract's cases on the News list: what it holds, its order, and paging. */
export function describeListing(harness: () => PostStoreHarness) {
  describe('only posts a visitor may see', () => {
    const POSTS: SeedPost[] = [
      { slug: 'news', publishedAt: hoursAgo(1) },
      { slug: 'draft', publishedAt: hoursAgo(2), hidden: 'draft' },
      { slug: 'taken-back', publishedAt: hoursAgo(3), hidden: 'taken-back' },
      { slug: 'older', publishedAt: hoursAgo(4) },
    ]

    it('lists, finds and counts no draft and no post taken back', async () => {
      const { store } = await harness().seed({ posts: POSTS })

      expect(slugs(await readAll(store, 1))).toEqual(['news', 'older'])
      expect(await store.findPage({ ...NEWS_LIST, page: 1, limit: 12 })).toMatchObject({ total: 2 })
      expect(slugs(await store.findLatest({ today: TODAY, limit: 12 }))).toEqual(['news', 'older'])
      expect(await store.getBySlug('draft')).toBeNull()
      expect(await store.getBySlug('taken-back')).toBeNull()
      expect(slugs(await store.listSlugs()).sort()).toEqual(['news', 'older'])
      expect(await store.countPublished(NEWS_LIST)).toBe(2)
    })

    it('shows a published post as published while a newer edit waits', async () => {
      const { store } = await harness().seed({
        posts: [{ slug: 'news', publishedAt: hoursAgo(1), unpublishedEdit: { title: 'Not yet' } }],
      })

      expect((await store.getBySlug('news'))?.title).toBe('news')
      expect((await store.findPage({ ...NEWS_LIST, page: 1, limit: 12 })).items[0]?.title).toBe(
        'news',
      )
      expect((await store.findLatest({ today: TODAY, limit: 1 }))[0]?.title).toBe('news')
    })
  })

  describe('order', () => {
    it('runs newest first, the one added later first at the same instant, no date last', async () => {
      const { store } = await harness().seed({ posts: SHUFFLED })

      expect(slugs((await store.findPage({ ...NEWS_LIST, page: 1, limit: 12 })).items)).toEqual(
        inOrder(SHUFFLED),
      )
    })
  })

  describe('paging', () => {
    it('numbers pages of `limit` posts, with the totals', async () => {
      const { store } = await harness().seed({ posts: SHUFFLED })
      const first = await store.findPage({ ...NEWS_LIST, page: 1, limit: 3 })
      const last = await store.findPage({ ...NEWS_LIST, page: 3, limit: 3 })

      expect(first).toMatchObject({ page: 1, pageCount: 3, total: 8, pageSize: 3 })
      expect(slugs(first.items)).toEqual(inOrder(SHUFFLED).slice(0, 3))
      expect(first.nextCursor).not.toBeNull()
      expect(last).toMatchObject({ page: 3, pageCount: 3, total: 8, pageSize: 3 })
      expect(slugs(last.items)).toEqual(inOrder(SHUFFLED).slice(6))
      expect(last.nextCursor).toBeNull()
    })

    it('gives an empty listing one empty page', async () => {
      const { store } = await harness().seed({ posts: [] })

      expect(await store.findPage({ ...NEWS_LIST, page: 1, limit: 12 })).toEqual({
        items: [],
        page: 1,
        pageCount: 1,
        total: 0,
        pageSize: 12,
        nextCursor: null,
      })
    })

    it('gives a page past the last one empty, with the totals', async () => {
      const { store } = await harness().seed({ posts: SHUFFLED })

      expect(await store.findPage({ ...NEWS_LIST, page: 9, limit: 3 })).toEqual({
        items: [],
        page: 9,
        pageCount: 3,
        total: 8,
        pageSize: 3,
        nextCursor: null,
      })
    })

    it.each([1, 2, 3])(
      'loads the rest from each bookmark, %i at a time, every post once',
      async (limit) => {
        const { store } = await harness().seed({ posts: SHUFFLED })

        expect(slugs(await readAll(store, limit))).toEqual(inOrder(SHUFFLED))
      },
    )

    it('skips and repeats nothing when posts leave the listing between two loads', async () => {
      const posts = [1, 2, 3, 4, 5, 6, 7].map((hours) => ({
        slug: `post-${hours}`,
        publishedAt: hoursAgo(hours),
      }))
      const { store, remove } = await harness().seed({ posts })
      const first = await store.findPage({ ...NEWS_LIST, page: 1, limit: 3 })
      // The last post on screen, which the bookmark follows, and one not loaded yet
      await remove('post-3')
      await remove('post-5')
      const after = toPostBookmark(first.nextCursor)
      if (!after) throw new Error('Page 1 should have a bookmark')

      const more = await store.findAfter({ ...NEWS_LIST, after, limit: 12 })
      expect(slugs(more.items)).toEqual(['post-4', 'post-6', 'post-7'])
      expect(more).toMatchObject({ total: 5, nextCursor: null })
    })

    it('goes on from a bookmark it never gave as from that point in the order', async () => {
      const posts = [1, 3, 5].map((hours) => ({
        slug: `post-${hours}`,
        publishedAt: hoursAgo(hours),
      }))
      const { store } = await harness().seed({ posts })

      const between = await store.findAfter({
        ...NEWS_LIST,
        after: bookmarkAt(hoursAgo(2)),
        limit: 12,
      })
      expect(slugs(between.items)).toEqual(['post-3', 'post-5'])
      expect(between).toMatchObject({ total: 3, nextCursor: null })
      const past = await store.findAfter({
        ...NEWS_LIST,
        after: bookmarkAt(hoursAgo(100)),
        limit: 12,
      })
      expect(past).toEqual({ items: [], nextCursor: null, total: 3 })
    })
  })
}
