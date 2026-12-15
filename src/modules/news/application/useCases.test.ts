import { describe, expect, it, vi } from 'vitest'

import { toPostBookmark } from '../domain/bookmark'
import { NEWS_LIST } from '../domain/listing'
import { fakePost, inMemoryPostStore } from '../testing/inMemoryPostStore'
import { findArchivePosts } from './findArchivePosts'
import { findPostPage } from './findPostPage'
import { findPostsAfter } from './findPostsAfter'
import { findRecentPosts } from './findRecentPosts'
import { listPostPageNumbers } from './listPostPageNumbers'

/**
 * News's use cases on the in-memory store: the listing at its page size, an archive block's
 * default limit and its picks, "You may also like" leaving out what the sidebar lists, and the
 * numbered pages. The store's own behavior is held to the real one by the contract tests.
 */

const NOW = Date.parse('2026-06-15T12:00:00.000Z')
const hoursAgo = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString()
const CIVIC = { id: '3', title: 'Civic' }

// 26 posts, newest first by id: three pages of 12, every third one civic
const posts = inMemoryPostStore(
  [...Array(26).keys()].map((index) =>
    fakePost({
      id: String(index + 1),
      slug: `post-${index + 1}`,
      publishedAt: hoursAgo(index + 1),
      categories: index % 3 === 0 ? [CIVIC] : [],
    }),
  ),
)
const slugs = (items: readonly { slug: string }[]) => items.map(({ slug }) => slug)
const first = (count: number) => [...Array(count).keys()].map((index) => `post-${index + 1}`)

describe('the News list (#125)', () => {
  it('gives a numbered page, 12 posts a page', async () => {
    const page = await findPostPage(posts, 3)

    expect(page).toMatchObject({ page: 3, pageSize: 12, pageCount: 3, total: 26 })
    expect(slugs(page.items)).toEqual(['post-25', 'post-26'])
  })

  it('goes on after a bookmark, 12 posts at a time', async () => {
    const after = toPostBookmark((await findPostPage(posts, 1)).nextCursor)
    if (!after) throw new Error('Page 1 should have a bookmark')

    const more = await findPostsAfter(posts, after)
    expect(slugs(more.items)).toEqual(first(24).slice(12))
    expect(more.total).toBe(26)
  })

  it('numbers every page for static pages, and none with no post', async () => {
    expect(await listPostPageNumbers(posts)).toEqual([1, 2, 3])
    expect(await listPostPageNumbers(inMemoryPostStore())).toEqual([])
  })

  it('asks the store for the News list by its listing, to page, go on and count', async () => {
    const store = inMemoryPostStore()
    const asked = {
      findPage: vi.spyOn(store, 'findPage'),
      findAfter: vi.spyOn(store, 'findAfter'),
      countPublished: vi.spyOn(store, 'countPublished'),
    }
    const after = toPostBookmark(`${hoursAgo(1)}|1`)
    if (!after) throw new Error('Not a bookmark')

    await findPostPage(store, 2)
    await findPostsAfter(store, after)
    await listPostPageNumbers(store)

    expect(asked.findPage).toHaveBeenCalledWith({ ...NEWS_LIST, page: 2, limit: 12 })
    expect(asked.findAfter).toHaveBeenCalledWith({ ...NEWS_LIST, after, limit: 12 })
    expect(asked.countPublished).toHaveBeenCalledWith(NEWS_LIST)
  })
})

describe('an archive block (#617)', () => {
  it('lists 3 of the newest when the editor leaves the limit empty or zero', async () => {
    for (const limit of [null, 0]) {
      const listed = await findArchivePosts(posts, { source: 'latest', limit, categoryIds: [] })
      expect(slugs(listed)).toEqual(first(3))
    }
  })

  it('lists the newest in its categories, up to its limit', async () => {
    const listed = await findArchivePosts(posts, {
      source: 'latest',
      limit: 2,
      categoryIds: [CIVIC.id],
    })

    expect(slugs(listed)).toEqual(['post-1', 'post-4'])
  })

  it('lists the posts the editor picked, as they are', async () => {
    const picked = [fakePost({ id: '9', slug: 'picked' })]
    const listed = await findArchivePosts(posts, { source: 'picked', posts: picked })

    expect(slugs(listed)).toEqual(['picked'])
  })
})

describe('"You may also like"', () => {
  it('lists the 3 newest the post and its sidebar don’t already show', async () => {
    const post = { id: '1', relatedPosts: [fakePost({ id: '3', slug: 'post-3' })] }

    expect(slugs(await findRecentPosts(posts, post))).toEqual(['post-2', 'post-4', 'post-5'])
  })
})
