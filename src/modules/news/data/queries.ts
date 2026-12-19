import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { parseCursor, type FeedMore, type FeedPage, type ItemId } from '@/platform/lib'
import { afterCursor, keysetSort, toFeedPage } from '@/platform/payload/keyset'
import { PUBLISHED } from '@/platform/payload/published'
import { toStoredId } from '@/platform/payload/storedId'

import type { PostBookmark } from '../domain/bookmark'
import type { PostListing } from '../domain/ports'
import type { PostDetail, PostSitemapEntry, PostSummary } from '../domain/types'
import { latestPostsWhere, searchMatch } from './filters'
import {
  SEARCH_RESULT_FIELDS,
  SUMMARY_FIELDS,
  toPostDetail,
  toPostSummary,
  toSearchResult,
} from './mappers'

/** The News list's order: newest first, the id as tie-break for equal dates (#125). */
const ORDER = 'desc'

/** One page of the News list, `limit` a page: page `page`, or the page after `after`. */
async function findListingPage({
  page,
  after,
  limit,
}: {
  page?: number
  after?: PostBookmark
  limit: number
}): Promise<FeedPage<PostSummary>> {
  const payload = await getPayload({ config: configPromise })
  const cursor = after === undefined ? null : parseCursor(after)
  if (after !== undefined && cursor === null) throw new Error('Not a bookmark of this store')

  const result = await payload.find({
    collection: 'posts',
    depth: 1,
    limit,
    page,
    sort: keysetSort('publishedAt', ORDER),
    overrideAccess: false,
    where: cursor ? { and: [PUBLISHED, afterCursor('publishedAt', ORDER, cursor)] } : PUBLISHED,
    select: SUMMARY_FIELDS,
  })

  return toFeedPage(result, {
    pageSize: limit,
    sortKey: (doc) => doc.publishedAt,
    map: toPostSummary,
  })
}

/** One numbered page of published posts, newest first: the first page and the no-JS pages. */
export function findPostPage({
  page,
  limit,
}: PostListing & {
  page: number
  limit: number
}): Promise<FeedPage<PostSummary>> {
  return findListingPage({ page, limit })
}

/**
 * The published posts after the bookmark `after` ("Load more"). Asking for what comes after the
 * last post shown, not for page n, means a post removed in between skips nothing (#125).
 */
export async function findPostsAfter({
  after,
  limit,
  ...listing
}: PostListing & {
  after: PostBookmark
  limit: number
}): Promise<FeedMore<PostSummary>> {
  const [result, total] = await Promise.all([
    findListingPage({ after, limit }),
    countPublishedPosts(listing),
  ])

  return { items: result.items, nextCursor: result.nextCursor, total }
}

/**
 * The newest published posts, leaving out `excludeIds`, and only those in `categoryIds` when
 * any are given; an id that names no stored item is dropped (#1826).
 */
export async function findLatestPosts({
  limit,
  excludeIds,
  categoryIds,
}: {
  limit: number
  excludeIds?: readonly ItemId[]
  categoryIds?: readonly ItemId[]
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
 * The post at `slug`: its latest draft, read past access control, or only what a visitor may
 * see.
 */
async function findBySlug(slug: string, draft: boolean): Promise<PostDetail | null> {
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

/** The published post at `slug`, or `null`. */
export function getPostBySlug(slug: string): Promise<PostDetail | null> {
  return findBySlug(slug, false)
}

/**
 * Editor preview (draft mode): the latest draft of the post at `slug`, read past access control.
 * Not part of `PostStore`, whose posts are a visitor's; only the composition root reaches it, when
 * Next.js says the request is a preview.
 */
export function findPostDraftBySlug(slug: string): Promise<PostDetail | null> {
  return findBySlug(slug, true)
}

/**
 * The slug of the published post with `id`, as a visitor may read it: access rules apply, so a
 * draft or a post a visitor can't read gives `null`, and so does an id that names no stored post.
 */
export async function findPostSlug(id: ItemId): Promise<string | null> {
  const storedId = toStoredId(id)
  if (storedId === null) return null
  const payload = await getPayload({ config: configPromise })

  const post = await payload.findByID({
    collection: 'posts',
    id: storedId,
    depth: 0,
    overrideAccess: false,
    disableErrors: true,
    select: { slug: true },
  })

  return post?.slug ?? null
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

/** How many posts the listing holds: every published one, until it has a field (#1817). */
export async function countPublishedPosts(_listing: PostListing): Promise<number> {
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
