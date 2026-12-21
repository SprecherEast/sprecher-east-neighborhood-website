import { cursorAfterLast, parseCursor } from '../cursor'
import type { ItemId } from '../itemId'
import type { FeedMore, FeedPage } from '../paging'

/**
 * Paging for an area's in-memory fake store (#1876): a numbered page and "Load more" over a listing
 * the fake has already sorted, with bookmarks in the kernel's keyset cursor form (#125), so every
 * fake pages exactly as the contract suites expect of the real stores. Ids are the fake's own,
 * whole numbers written as text.
 */

/** Where an item stands in its listing: its sort date (or none) and its id. */
export type FeedPosition = { key: string | null; id: ItemId }

export function inMemoryFeed<T>(position: (item: T) => FeedPosition) {
  /** The bookmark after the last of `items`, when more follow. */
  const bookmarkAfter = (items: readonly T[], hasMore: boolean) =>
    cursorAfterLast(
      items.map((item) => {
        const { key, id } = position(item)
        return { key, id: Number(id) }
      }),
      ({ key }) => key,
      hasMore,
    )

  return {
    /** Page `page` of `all`, `limit` a page; an empty listing still has its one, empty, page. */
    page(all: readonly T[], { page, limit }: { page: number; limit: number }): FeedPage<T> {
      const items = all.slice((page - 1) * limit, page * limit)
      return {
        items,
        page,
        pageCount: Math.max(1, Math.ceil(all.length / limit)),
        total: all.length,
        pageSize: limit,
        nextCursor: bookmarkAfter(items, page * limit < all.length),
      }
    },

    /**
     * The `limit` items of `all` that `follows` says come after the bookmark `after`, and how many
     * `all` holds. A string that is no bookmark throws: the fake never made it.
     */
    after(
      all: readonly T[],
      { after, limit }: { after: string; limit: number },
      follows: (item: T, mark: FeedPosition) => boolean,
    ): FeedMore<T> {
      const cursor = parseCursor(after)
      if (!cursor) throw new Error('Not a bookmark this store made')
      const mark = { key: cursor.key, id: String(cursor.id) }
      const rest = all.filter((item) => follows(item, mark))
      const items = rest.slice(0, limit)
      return { items, nextCursor: bookmarkAfter(items, rest.length > limit), total: all.length }
    },
  }
}
