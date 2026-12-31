import { describe, expect, it } from 'vitest'

import type { PostStoreHarness, SeedPost } from '../postStoreContract'
import { hoursAgo, NEWS_LIST, slugs, TODAY } from './fixtures'

/** The contract's cases on the latest posts, one post by its address, the sitemap and the count. */
export function describeLookups(harness: () => PostStoreHarness) {
  const CATEGORIES = [
    { key: 'civic', title: 'Civic' },
    { key: 'parks', title: 'Parks' },
  ]
  const POSTS: SeedPost[] = [
    { slug: 'plain', publishedAt: hoursAgo(4) },
    { slug: 'civic-new', publishedAt: hoursAgo(1), categories: ['civic'] },
    { slug: 'civic-old', publishedAt: hoursAgo(5), categories: ['civic'] },
    { slug: 'both', publishedAt: hoursAgo(3), categories: ['civic', 'parks'] },
    { slug: 'parks-new', publishedAt: hoursAgo(2), categories: ['parks'] },
  ]
  const NEWEST_FIRST = ['civic-new', 'parks-new', 'both', 'plain', 'civic-old']
  const seed = () => harness().seed({ posts: POSTS, categories: CATEGORIES })

  describe('the latest posts', () => {
    it('gives the newest, at most `limit`', async () => {
      const { store } = await seed()

      expect(slugs(await store.findLatest({ today: TODAY, limit: 3 }))).toEqual(
        NEWEST_FIRST.slice(0, 3),
      )
      expect(slugs(await store.findLatest({ today: TODAY, limit: 12 }))).toEqual(NEWEST_FIRST)
    })

    it('leaves out the posts it is asked to', async () => {
      const { store, postIds } = await seed()
      const excludeIds = [postIds['parks-new'] ?? '', postIds.plain ?? '']

      expect(slugs(await store.findLatest({ today: TODAY, limit: 12, excludeIds }))).toEqual([
        'civic-new',
        'both',
        'civic-old',
      ])
    })

    it('keeps only posts in one of the categories, when any are given', async () => {
      const { store, categoryIds } = await seed()
      const { civic = '', parks = '' } = categoryIds

      expect(
        slugs(await store.findLatest({ today: TODAY, limit: 12, categoryIds: [civic] })),
      ).toEqual(['civic-new', 'both', 'civic-old'])
      expect(
        slugs(await store.findLatest({ today: TODAY, limit: 2, categoryIds: [parks, civic] })),
      ).toEqual(['civic-new', 'parks-new'])
      expect(slugs(await store.findLatest({ today: TODAY, limit: 12, categoryIds: [] }))).toEqual(
        NEWEST_FIRST,
      )
    })

    // Ids are opaque text: one that is no id of this store names nothing, and is no error (#1826)
    const NOT_IDS = ['not-an-id', '', '-1', '1.5', '999999']

    it.each(NOT_IDS)('leaves out nothing for the post %j', async (id) => {
      const { store } = await seed()

      expect(slugs(await store.findLatest({ today: TODAY, limit: 12, excludeIds: [id] }))).toEqual(
        NEWEST_FIRST,
      )
    })

    it.each(NOT_IDS)(
      'lists nothing in the category %j, beside a real one only its posts',
      async (id) => {
        const { store, categoryIds } = await seed()

        expect(await store.findLatest({ today: TODAY, limit: 12, categoryIds: [id] })).toEqual([])
        expect(
          slugs(
            await store.findLatest({
              today: TODAY,
              limit: 12,
              categoryIds: [id, categoryIds.parks ?? ''],
            }),
          ),
        ).toEqual(['parks-new', 'both'])
      },
    )
  })

  describe('one post and its address', () => {
    it('finds a post by its slug, and nothing for a slug no post has', async () => {
      const { store, postIds, categoryIds } = await seed()

      expect(await store.getBySlug('both')).toMatchObject({
        id: postIds.both,
        kind: 'post',
        slug: 'both',
        title: 'both',
        publishedAt: hoursAgo(3),
        categories: [
          { id: categoryIds.civic, title: 'Civic' },
          { id: categoryIds.parks, title: 'Parks' },
        ],
      })
      expect(await store.getBySlug('no-such-post')).toBeNull()
    })

    it('gives the slug of a post by its id', async () => {
      const { store, postIds } = await seed()

      expect(await store.findSlug(postIds.both ?? '')).toBe('both')
    })

    it.each(['not-an-id', '', '-1', '1.5', '999999'])(
      'gives nothing for the id %j, which the store never gave',
      async (id) => {
        const { store } = await seed()

        expect(await store.findSlug(id)).toBeNull()
      },
    )

    it('gives nothing for a draft, a post taken back or a deleted post, so a redirect reveals none', async () => {
      const { store, postIds, remove } = await harness().seed({
        posts: [
          { slug: 'draft', publishedAt: hoursAgo(1), hidden: 'draft' },
          { slug: 'taken-back', publishedAt: hoursAgo(2), hidden: 'taken-back' },
          { slug: 'gone', publishedAt: hoursAgo(3) },
          { slug: 'kept', publishedAt: hoursAgo(4) },
        ],
      })
      await remove('gone')

      expect(await store.findSlug(postIds.draft ?? '')).toBeNull()
      expect(await store.findSlug(postIds['taken-back'] ?? '')).toBeNull()
      expect(await store.findSlug(postIds.gone ?? '')).toBeNull()
      expect(await store.findSlug(postIds.kept ?? '')).toBe('kept')
    })

    it('names its authors in the order editors set them', async () => {
      const { store } = await harness().seed({
        posts: [
          { slug: 'signed', publishedAt: hoursAgo(1), authors: ['Ben', 'Ana'] },
          { slug: 'unsigned', publishedAt: hoursAgo(2) },
        ],
      })

      expect((await store.getBySlug('signed'))?.authors).toEqual(['Ben', 'Ana'])
      expect((await store.getBySlug('unsigned'))?.authors).toEqual([])
    })

    it('lists only the related posts a visitor may see, in the order editors set them', async () => {
      const { store } = await harness().seed({
        posts: [
          { slug: 'first', publishedAt: hoursAgo(3) },
          { slug: 'draft', publishedAt: hoursAgo(2), hidden: 'draft' },
          { slug: 'taken-back', publishedAt: hoursAgo(4), hidden: 'taken-back' },
          { slug: 'second', publishedAt: hoursAgo(5) },
          {
            slug: 'main',
            publishedAt: hoursAgo(1),
            related: ['second', 'draft', 'taken-back', 'first'],
          },
        ],
      })

      expect(slugs((await store.getBySlug('main'))?.relatedPosts ?? [])).toEqual([
        'second',
        'first',
      ])
    })
  })

  describe('the sitemap and the count', () => {
    it('lists every post’s slug and last edit, and counts them', async () => {
      const { store } = await seed()
      const entries = await store.listSlugs()

      expect(slugs(entries).sort()).toEqual([...NEWEST_FIRST].sort())
      for (const { updatedAt } of entries) expect(Number.isNaN(Date.parse(updatedAt))).toBe(false)
      expect(await store.countPublished(NEWS_LIST)).toBe(5)
    })

    it('counts nothing and lists nothing when no post is published', async () => {
      const { store } = await harness().seed({
        posts: [{ slug: 'draft', publishedAt: hoursAgo(1), hidden: 'draft' }],
      })

      expect(await store.countPublished(NEWS_LIST)).toBe(0)
      expect(await store.listSlugs()).toEqual([])
    })
  })
}
