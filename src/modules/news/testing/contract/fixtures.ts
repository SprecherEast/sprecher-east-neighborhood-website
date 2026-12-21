import { expect } from 'vitest'

import { toPostBookmark, type PostBookmark } from '../../domain/bookmark'
import { NEWS_LIST } from '../../domain/listing'
import type { PostStore } from '../../domain/ports'
import type { PostSummary } from '../../domain/types'
import type { SeedPost } from '../postStoreContract'

/** What the contract's cases share: the time they run at, the posts they store, how they read. */

const NOW = Date.parse('2026-06-15T12:00:00.000Z')
/** A publishing time `hours` hours before the cases' now, as a store keeps it. */
export const hoursAgo = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString()

export const slugs = (posts: readonly Pick<PostSummary, 'slug'>[]) => posts.map(({ slug }) => slug)

/**
 * The posts in the News list's order, by slug: newest first, the one stored later first at the
 * same instant (`posts` gives them in the order they were stored), a post with no date last. Ids
 * are opaque, so the order is read from the seed, not from them.
 */
export function inOrder(posts: readonly SeedPost[]): string[] {
  const rank = ({ publishedAt }: SeedPost) =>
    publishedAt === null ? -Infinity : Date.parse(publishedAt)
  return posts
    .map((post, stored) => ({ post, stored }))
    .sort((a, b) => rank(b.post) - rank(a.post) || b.stored - a.stored)
    .map(({ post }) => post.slug)
}

/** The whole News list as a reader gets it: page 1, then "Load more" from each bookmark. */
export async function readAll(store: PostStore, limit: number) {
  const first = await store.findPage({ ...NEWS_LIST, page: 1, limit })
  const seen = [...first.items]
  let bookmark: PostBookmark | null = toPostBookmark(first.nextCursor)
  while (bookmark) {
    const more = await store.findAfter({ ...NEWS_LIST, after: bookmark, limit })
    expect(more.total).toBe(first.total)
    seen.push(...more.items)
    bookmark = toPostBookmark(more.nextCursor)
  }
  return seen
}

/** The bookmark a store would give after a post at `publishedAt` with an id no store gave. */
export function bookmarkAt(publishedAt: string): PostBookmark {
  const bookmark = toPostBookmark(`${publishedAt}|999999`)
  if (!bookmark) throw new Error(`Not a bookmark: ${publishedAt}`)
  return bookmark
}

// Stored out of date order, so ids don't follow dates: three share one instant, one has no date
export const SHUFFLED: SeedPost[] = [
  { slug: 'two-hours', publishedAt: hoursAgo(2) },
  { slug: 'shared-a', publishedAt: hoursAgo(5) },
  { slug: 'undated', publishedAt: null },
  { slug: 'newest', publishedAt: hoursAgo(1) },
  { slug: 'shared-b', publishedAt: hoursAgo(5) },
  { slug: 'oldest', publishedAt: hoursAgo(9) },
  { slug: 'four-hours', publishedAt: hoursAgo(4) },
  { slug: 'shared-c', publishedAt: hoursAgo(5) },
]
