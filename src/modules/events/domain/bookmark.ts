import { parseCursor } from '@/platform/lib'

declare const bookmarkBrand: unique symbol

/**
 * Where "Load more" goes on from (#125): the string a page of events returned as its
 * `nextCursor`. Screens and clients treat it as opaque and only hand it back; the store that made
 * it reads it. Its form is the kernel's keyset cursor (`platform/lib/cursor.ts`), so every store
 * of events writes and reads the same bookmark.
 */
export type EventBookmark = string & { readonly [bookmarkBrand]: true }

/**
 * `value` as a bookmark, from a client request, or `null` when it can't be one: checked before
 * any store sees it, so no string a visitor sent reaches a query unchecked.
 */
export function toEventBookmark(value: unknown): EventBookmark | null {
  return parseCursor(value) === null ? null : (value as EventBookmark)
}
