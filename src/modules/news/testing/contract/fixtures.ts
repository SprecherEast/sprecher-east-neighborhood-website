import { expect } from 'vitest'

import { toPostBookmark, type PostBookmark } from '../../domain/bookmark'
import type { PostListing, PostStore } from '../../domain/ports'
import type { PostSummary } from '../../domain/types'
import type { SeedPost } from '../postStoreContract'

/** What the contract's cases share: the time they run at, the posts they store, how they read. */

const NOW = Date.parse('2026-06-15T12:00:00.000Z')
/** A publishing time `hours` hours before the cases' now, as a store keeps it. */
export const hoursAgo = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString()

/** The day the cases run on, as the composition root reads it: the site's date at midnight UTC. */
export const TODAY = '2026-06-15T00:00:00.000Z'
/** The cases' day and the days around it, as an editor sets "Current until" (#1817). */
export const DAY = { yesterday: '2026-06-14', today: '2026-06-15', tomorrow: '2026-06-16' }

/** The News list on the cases' day: the posts current then. */
export const NEWS_LIST: PostListing = { shelf: 'current', today: TODAY }
/** Past news on the cases' day: the posts whose "Current until" day is over (#1817). */
export const PAST_NEWS: PostListing = { shelf: 'past', today: TODAY }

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

/**
 * A whole listing as a reader gets it, the News list unless another is named: page 1, then "Load
 * more" from each bookmark.
 */
export async function readAll(store: PostStore, limit: number, listing: PostListing = NEWS_LIST) {
  const first = await store.findPage({ ...listing, page: 1, limit })
  const seen = [...first.items]
  let bookmark: PostBookmark | null = toPostBookmark(first.nextCursor)
  while (bookmark) {
    const more = await store.findAfter({ ...listing, after: bookmark, limit })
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
