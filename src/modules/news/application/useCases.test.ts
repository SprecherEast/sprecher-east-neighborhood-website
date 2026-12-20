import { describe, expect, it, vi } from 'vitest'

import { toPostBookmark } from '../domain/bookmark'
import { fakePost, inMemoryPostStore } from '../testing/inMemoryPostStore'
import { fakeSearchEntry, inMemorySearchIndex } from '../testing/inMemorySearchIndex'
import { findArchivePosts } from './findArchivePosts'
import { findPostPage } from './findPostPage'
import { findPostsAfter } from './findPostsAfter'
import { findRecentPosts } from './findRecentPosts'
import { findSearchResults } from './findSearchResults'
import { hasPastNews } from './hasPastNews'
import { listPostPageNumbers } from './listPostPageNumbers'
import { DAY, hoursAgo, NEWS_LIST, PAST_NEWS, TODAY } from '../testing/contract/fixtures'

/**
 * News's use cases on the in-memory store: the News list and Past news at their page size, an
 * archive block's default limit and its picks, "You may also like" leaving out what the sidebar
 * lists, and the numbered pages. Each takes the day it is read on, which only the composition root
 * reads from the clock. Search's first results come from the in-memory index (#1877). The stores'
 * own behavior is held to the real ones by the contract tests.
 */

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
    const page = await findPostPage(posts, TODAY, 'current', 3)

    expect(page).toMatchObject({ page: 3, pageSize: 12, pageCount: 3, total: 26 })
    expect(slugs(page.items)).toEqual(['post-25', 'post-26'])
  })

  it('goes on after a bookmark, 12 posts at a time', async () => {
    const after = toPostBookmark((await findPostPage(posts, TODAY, 'current', 1)).nextCursor)
    if (!after) throw new Error('Page 1 should have a bookmark')

    const more = await findPostsAfter(posts, TODAY, 'current', after)
    expect(slugs(more.items)).toEqual(first(24).slice(12))
    expect(more.total).toBe(26)
  })

  it('numbers every page for static pages, and none with no post', async () => {
    expect(await listPostPageNumbers(posts, TODAY, 'current')).toEqual([1, 2, 3])
    expect(await listPostPageNumbers(inMemoryPostStore(), TODAY, 'current')).toEqual([])
  })

  it('asks the store for a listing by its shelf and day, to page, go on and count', async () => {
    const store = inMemoryPostStore()
    const asked = {
      findPage: vi.spyOn(store, 'findPage'),
      findAfter: vi.spyOn(store, 'findAfter'),
      countPublished: vi.spyOn(store, 'countPublished'),
    }
    const after = toPostBookmark(`${hoursAgo(1)}|1`)
    if (!after) throw new Error('Not a bookmark')

    await findPostPage(store, TODAY, 'current', 2)
    await findPostsAfter(store, TODAY, 'past', after)
    await listPostPageNumbers(store, TODAY, 'past')

    expect(asked.findPage).toHaveBeenCalledWith({ ...NEWS_LIST, page: 2, limit: 12 })
    expect(asked.findAfter).toHaveBeenCalledWith({ ...PAST_NEWS, after, limit: 12 })
    expect(asked.countPublished).toHaveBeenCalledWith(PAST_NEWS)
  })
})

describe('Past news (#1817)', () => {
  // 14 posts whose day is over, every other one with a day still to come or none
  const shelved = inMemoryPostStore(
    [...Array(28).keys()].map((index) =>
      fakePost({
        id: String(index + 1),
        slug: `post-${index + 1}`,
        publishedAt: hoursAgo(index + 1),
        currentUntil: index % 2 === 0 ? DAY.yesterday : index % 4 === 1 ? DAY.today : null,
      }),
    ),
  )
  const past = (count: number) => [...Array(count).keys()].map((index) => `post-${index * 2 + 1}`)

  it('lists the posts whose day is over, newest first, 12 a page, and the rest after that', async () => {
    const page = await findPostPage(shelved, TODAY, 'past', 1)
    expect(page).toMatchObject({ page: 1, pageCount: 2, total: 14 })
    expect(slugs(page.items)).toEqual(past(12))

    const after = toPostBookmark(page.nextCursor)
    if (!after) throw new Error('Page 1 should have a bookmark')
    const more = await findPostsAfter(shelved, TODAY, 'past', after)
    expect(slugs(more.items)).toEqual(past(14).slice(12))
    expect(more).toMatchObject({ total: 14, nextCursor: null })
  })

  it('keeps them off the News list', async () => {
    const page = await findPostPage(shelved, TODAY, 'current', 1)

    expect(page.total).toBe(14)
    expect(page.items.some(({ slug }) => past(14).includes(slug))).toBe(false)
  })

  it('numbers its own pages for static pages', async () => {
    expect(await listPostPageNumbers(shelved, TODAY, 'past')).toEqual([1, 2])
  })

  it('is offered under the News list only when it holds a post', async () => {
    expect(await hasPastNews(shelved, TODAY)).toBe(true)
    expect(await hasPastNews(posts, TODAY)).toBe(false)
    expect(await hasPastNews(inMemoryPostStore(), TODAY)).toBe(false)
  })

  it('leaves them out of the latest posts and "You may also like"', async () => {
    const latest = await findArchivePosts(shelved, TODAY, {
      source: 'latest',
      limit: 3,
      categoryIds: [],
    })
    expect(slugs(latest)).toEqual(['post-2', 'post-4', 'post-6'])
    const post = { id: '2', relatedPosts: [] }
    expect(slugs(await findRecentPosts(shelved, TODAY, post))).toEqual([
      'post-4',
      'post-6',
      'post-8',
    ])
  })

  it('keeps a post the editor picked, whatever its day', async () => {
    const picked = [fakePost({ id: '9', slug: 'picked', currentUntil: DAY.yesterday })]
    const listed = await findArchivePosts(shelved, TODAY, { source: 'picked', posts: picked })

    expect(slugs(listed)).toEqual(['picked'])
  })
})

describe('an archive block (#617)', () => {
  it('lists 3 of the newest when the editor leaves the limit empty or zero', async () => {
    for (const limit of [null, 0]) {
      const listed = await findArchivePosts(posts, TODAY, {
        source: 'latest',
        limit,
        categoryIds: [],
      })
      expect(slugs(listed)).toEqual(first(3))
    }
  })

  it('lists the newest in its categories, up to its limit', async () => {
    const listed = await findArchivePosts(posts, TODAY, {
      source: 'latest',
      limit: 2,
      categoryIds: [CIVIC.id],
    })

    expect(slugs(listed)).toEqual(['post-1', 'post-4'])
  })

  it('lists the posts the editor picked, as they are', async () => {
    const picked = [fakePost({ id: '9', slug: 'picked' })]
    const listed = await findArchivePosts(posts, TODAY, { source: 'picked', posts: picked })

    expect(slugs(listed)).toEqual(['picked'])
  })
})

describe('"You may also like"', () => {
  it('lists the 3 newest the post and its sidebar don’t already show', async () => {
    const post = { id: '1', relatedPosts: [fakePost({ id: '3', slug: 'post-3' })] }

    expect(slugs(await findRecentPosts(posts, TODAY, post))).toEqual(['post-2', 'post-4', 'post-5'])
  })
})

describe('search (#1877)', () => {
  // 15 entries, the one indexed last first in the results
  const index = inMemorySearchIndex(
    [...Array(15).keys()].map((n) =>
      fakeSearchEntry({ id: String(n + 1), slug: `entry-${n + 1}` }),
    ),
  )

  it('shows the first 12 entries for an empty query, the one indexed last first', async () => {
    const results = await findSearchResults(index, '')

    expect(results).toHaveLength(12)
    expect(slugs(results).slice(0, 2)).toEqual(['entry-15', 'entry-14'])
  })

  it('shows only the entries matching the query', async () => {
    expect(slugs(await findSearchResults(index, 'entry-12'))).toEqual(['entry-12'])
  })
})
