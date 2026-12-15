import { cursorAfterLast, parseCursor, type ItemId, type RichTextValue } from '@/platform/lib'

import type { PostStore } from '../domain/ports'
import type { PostDetail, PostSummary } from '../domain/types'

/**
 * An in-memory store of posts, for tests of the use cases: it holds only posts a visitor may see,
 * as the port promises, and the contract tests (`postStoreContract.ts`) hold it to the real store's
 * behavior. Like the real store, it gives ids as whole numbers written as text and orders posts
 * published at the same instant by that number; an id it never gave names nothing.
 */

/** A post as the fake holds it: what its page shows, its related posts by id. */
export type StoredFakePost = Omit<PostDetail, 'relatedPosts'> & { relatedIds: ItemId[] }

/** A post with every field a test doesn't care about left empty. */
export function fakePost(
  fields: Pick<PostDetail, 'id' | 'slug'> & Partial<StoredFakePost>,
): StoredFakePost {
  return {
    kind: 'post',
    title: fields.slug,
    publishedAt: null,
    categories: [],
    description: null,
    image: null,
    source: null,
    heroImage: null,
    backdrop: null,
    content: {} as RichTextValue,
    authors: [],
    relatedIds: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    meta: { title: null, description: null, image: null },
    ...fields,
  }
}

/** What a card shows of a post. */
function toSummary(post: StoredFakePost): PostSummary {
  const { id, kind, slug, title, publishedAt, categories, description, image, source } = post
  return { id, kind, slug, title, publishedAt, categories, description, image, source }
}

/** The number this store keeps behind an id it gave. */
const stored = (id: ItemId) => Number(id)

type Position = Pick<PostSummary, 'id' | 'publishedAt'>

/** Where a post stands in the listing: dated before undated, newer first, then higher id first. */
const rank = ({ id, publishedAt }: Position) => [
  publishedAt === null ? 1 : 0,
  publishedAt === null ? 0 : -Date.parse(publishedAt),
  -stored(id),
]

/** The listing's total order: negative when `a` comes before `b`. */
function compare(a: Position, b: Position): number {
  const [x, y] = [rank(a), rank(b)]
  return x.map((value, index) => value - (y[index] ?? 0)).find((step) => step !== 0) ?? 0
}

/** The bookmark after the last of `items`, in the kernel's cursor form, when more follow. */
const bookmarkAfter = (items: readonly PostSummary[], hasMore: boolean) =>
  cursorAfterLast(
    items.map(({ id, publishedAt }) => ({ id: stored(id), publishedAt })),
    (item) => item.publishedAt,
    hasMore,
  )

/**
 * A store of `posts`, all visible to a visitor. It reads the array on every call, so a test can
 * take a post out between two reads, as a removal would.
 */
export function inMemoryPostStore(posts: StoredFakePost[] = []): PostStore {
  const listing = () => posts.map(toSummary).sort(compare)

  return {
    async findPage({ page, limit }) {
      const all = listing()
      const items = all.slice((page - 1) * limit, page * limit)
      return {
        items,
        page,
        // An empty listing still has its one, empty, page
        pageCount: Math.max(1, Math.ceil(all.length / limit)),
        total: all.length,
        pageSize: limit,
        nextCursor: bookmarkAfter(items, page * limit < all.length),
      }
    },

    async findAfter({ after, limit }) {
      const cursor = parseCursor(after)
      if (!cursor) throw new Error('Not a bookmark this store made')
      const all = listing()
      const mark = { id: String(cursor.id), publishedAt: cursor.key }
      const rest = all.filter((post) => compare(post, mark) > 0)
      const items = rest.slice(0, limit)
      return { items, nextCursor: bookmarkAfter(items, rest.length > limit), total: all.length }
    },

    async findLatest({ limit, excludeIds = [], categoryIds = [] }) {
      return listing()
        .filter(({ id }) => !excludeIds.includes(id))
        .filter(
          ({ categories }) =>
            categoryIds.length === 0 || categories.some(({ id }) => categoryIds.includes(id)),
        )
        .slice(0, limit)
    },

    async getBySlug(slug) {
      const post = posts.find((candidate) => candidate.slug === slug)
      if (!post) return null
      const { relatedIds, ...detail } = post
      const relatedPosts = relatedIds.flatMap((id) => {
        const related = posts.find((candidate) => candidate.id === id)
        return related ? [toSummary(related)] : []
      })
      return { ...detail, relatedPosts }
    },

    async listSlugs() {
      return posts.map(({ slug, updatedAt }) => ({ slug, updatedAt }))
    },

    async countPublished() {
      return posts.length
    },
  }
}
