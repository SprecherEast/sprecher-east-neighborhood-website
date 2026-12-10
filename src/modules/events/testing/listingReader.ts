import type { CategoryStore, ItemId } from '@/platform/lib'

import { toEventBookmark } from '../domain/bookmark'
import type { EventStore } from '../domain/ports'
import { EVENT_PAGE_SIZE, type EventScope } from '../domain/scope'
import { findEventFilterMenu } from '../application/findEventFilterMenu'

/**
 * How a test reads a store's listings: page 1 and what follows a page's bookmark, at page size, and
 * the filter row the use case builds from the store and the content base's `categories`.
 */
export function listingReader(events: () => EventStore, categories?: () => CategoryStore) {
  const listing = (scope: EventScope, today: string, categoryId?: ItemId) => ({
    scope,
    today,
    categoryId,
    limit: EVENT_PAGE_SIZE[scope],
  })
  return {
    firstPage: (scope: EventScope, today: string, categoryId?: ItemId) =>
      events().findPage({ ...listing(scope, today, categoryId), page: 1 }),
    pageAfter(scope: EventScope, cursor: string | null, today: string, categoryId?: ItemId) {
      const after = toEventBookmark(cursor)
      if (!after) throw new Error(`Not a bookmark: ${cursor}`)
      return events().findAfter({ ...listing(scope, today, categoryId), after })
    },
    filterMenu(today: string) {
      if (!categories) throw new Error('No categories store given')
      return findEventFilterMenu(events(), categories(), today)
    },
  }
}
