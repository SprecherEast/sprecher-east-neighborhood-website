/**
 * Paging for the listings that load more as you scroll (/posts, /events). Kept free of Payload
 * and Next imports so the proxy (`src/proxy.ts`, #119), pages and server actions share one rule.
 */

/** Highest page a client may request — a sanity bound, far above real content. */
export const MAX_PAGE = 500

/**
 * One numbered page of a listing, in the site's own words (#1826): what a page renders first.
 * `items` are the page's items, `page` its number, `pageCount` how many pages the listing has
 * (an empty listing still has its one, empty, page), `total` how many items the whole listing
 * holds and `pageSize` how many a page holds. `nextCursor` is where "Load more" continues from
 * (#125), or `null` on the last page. A store translates its own result into this at its edge.
 */
export type FeedPage<T> = {
  items: T[]
  page: number
  pageCount: number
  total: number
  pageSize: number
  nextCursor: string | null
}

/**
 * What "Load more" fetches: the items after a cursor, the cursor after them (`null` when none
 * are left) and how many items the whole listing holds now.
 */
export type FeedMore<T> = {
  items: T[]
  nextCursor: string | null
  total: number
}

/** Validates a page number coming from a URL or a client request. */
export function parsePageNumber(value: unknown): number | null {
  // Only plain decimal digits without leading zeros, or an integer: rejects "0x10", "2e2",
  // "02" (a duplicate of page 2), true, [2], etc.
  const page =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value)
        ? Number(value)
        : NaN
  return Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : null
}

/** The page numbers a listing of `total` items needs at `pageSize` per page: 1, 2, … */
export function toPageNumbers(total: number, pageSize: number): number[] {
  return Array.from({ length: Math.ceil(total / pageSize) }, (_, index) => index + 1)
}

/** The most items one list may hold, whatever its caller asks for: a sanity bound, like `MAX_PAGE`. */
export const MAX_LIST_LIMIT = 100

/**
 * How many items a list asked for at most `limit` may hold: the whole number at or below it, never
 * more than `MAX_LIST_LIMIT`, and none for a limit below one or one that is not a finite number.
 */
export const listLimit = (limit: number): number =>
  Number.isFinite(limit) && limit >= 1 ? Math.min(Math.floor(limit), MAX_LIST_LIMIT) : 0
