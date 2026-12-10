import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { cursorAfterLast, type FeedMore, type FeedPage, type SortCursor } from '@/platform/lib'
import { afterCursor, keysetSort } from '@/platform/payload/keyset'
import { PUBLISHED } from '@/platform/payload/published'

import type { PostDetail, PostSitemapEntry, PostSummary } from '../domain/types'
import { latestPostsWhere, searchMatch } from './filters'
import {
  SEARCH_RESULT_FIELDS,
  SUMMARY_FIELDS,
  toPostDetail,
  toPostSummary,
  toSearchResult,
} from './mappers'

/** Posts per page on /posts, its numbered pages and each "Load more". */
export const POSTS_PAGE_SIZE = 12

/** The news listing's order: newest first, the id as tie-break for equal dates (#125). */
const ORDER = 'desc'

/** One page of the news listing: page `page`, or the page after `after`. */
async function findListingPage({
  page,
  after,
}: {
  page?: number
  after?: SortCursor
}): Promise<FeedPage<PostSummary>> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: POSTS_PAGE_SIZE,
    page,
    sort: keysetSort('publishedAt', ORDER),
    overrideAccess: false,
    where: after ? { and: [PUBLISHED, afterCursor('publishedAt', ORDER, after)] } : PUBLISHED,
    select: SUMMARY_FIELDS,
  })

  // Payload's paginated result, in the kernel's words (#1826)
  return {
    items: result.docs.map(toPostSummary),
    page: result.page ?? page ?? 1,
    pageCount: result.totalPages,
    total: result.totalDocs,
    pageSize: POSTS_PAGE_SIZE,
    nextCursor: cursorAfterLast(result.docs, (doc) => doc.publishedAt, result.hasNextPage),
  }
}

/** One numbered page of published posts, newest first: the first page and the no-JS pages. */
export function findPostPage(page: number): Promise<FeedPage<PostSummary>> {
  return findListingPage({ page })
}

/**
 * The published posts after `cursor` ("Load more"). Asking for what comes after the last post
 * shown, not for page n, means a post removed in between skips nothing (#125).
 */
export async function findPostsAfter(cursor: SortCursor): Promise<FeedMore<PostSummary>> {
  const [result, total] = await Promise.all([
    findListingPage({ after: cursor }),
    countPublishedPosts(),
  ])

  return { items: result.items, nextCursor: result.nextCursor, total }
}

/**
 * The newest published posts, leaving out `excludeIds`, and only those in `categoryIds` when
 * any are given.
 */
export async function findLatestPosts({
  limit,
  excludeIds,
  categoryIds,
}: {
  limit: number
  excludeIds?: number[]
  categoryIds?: number[]
}): Promise<PostSummary[]> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'posts',
    depth: 1,
    limit,
    sort: '-publishedAt',
    overrideAccess: false,
    where: latestPostsWhere({ excludeIds, categoryIds }),
    select: SUMMARY_FIELDS,
  })

  return result.docs.map(toPostSummary)
}

/**
 * The post at `slug`, or `null`. With `draft`, the latest draft, read past access control so
 * editors can preview it; otherwise only what a visitor may see.
 */
export async function getPostBySlug(
  slug: string,
  { draft }: { draft: boolean },
): Promise<PostDetail | null> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'posts',
    draft,
    limit: 1,
    overrideAccess: draft,
    pagination: false,
    where: { slug: { equals: slug } },
  })

  const doc = result.docs[0]
  return doc ? toPostDetail(doc) : null
}

/** Every published post's slug and last edit. */
export async function listPostSlugs(): Promise<PostSitemapEntry[]> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'posts',
    draft: false,
    depth: 0,
    limit: 1000,
    pagination: false,
    overrideAccess: false,
    where: PUBLISHED,
    select: { slug: true, updatedAt: true },
  })

  return result.docs.map(({ slug, updatedAt }) => ({ slug, updatedAt }))
}

/** How many posts are published. */
export async function countPublishedPosts(): Promise<number> {
  const payload = await getPayload({ config: configPromise })

  const { totalDocs } = await payload.count({
    collection: 'posts',
    overrideAccess: false,
    where: PUBLISHED,
  })

  return totalDocs
}

/** How many results the search page shows. */
const SEARCH_RESULTS_LIMIT = 12

/**
 * Search entries (posts and events) whose title, slug or search-engine title or description
 * contains `query`; every entry when `query` is empty.
 */
export async function findSearchResults(query: string): Promise<PostSummary[]> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'search',
    depth: 1,
    limit: SEARCH_RESULTS_LIMIT,
    // No page count needed: the page shows the first results only
    pagination: false,
    overrideAccess: false,
    select: SEARCH_RESULT_FIELDS,
    // Only which collection the entry copies is read, not the post or event itself
    populate: { posts: { slug: true }, events: { slug: true } },
    where: searchMatch(query),
  })

  return result.docs.flatMap((doc) => toSearchResult(doc) ?? [])
}
