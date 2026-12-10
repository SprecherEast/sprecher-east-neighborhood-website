import type { FeedMore, ItemId } from '@/platform/lib'
import { startOfToday } from '@/platform/lib/timezone'

import type { EventBookmark } from '../domain/bookmark'
import type { EventStore } from '../domain/ports'
import { EVENT_PAGE_SIZE, type EventScope } from '../domain/scope'
import type { EventSummary } from '../domain/types'

/**
 * The upcoming or past events after the bookmark `after` ("Load more"), as of today in the site
 * timezone, in the category with id `categoryId` when one is given (#122).
 */
export function findEventsAfter(
  events: Pick<EventStore, 'findAfter'>,
  scope: EventScope,
  after: EventBookmark,
  categoryId?: ItemId,
): Promise<FeedMore<EventSummary>> {
  return events.findAfter({
    scope,
    today: startOfToday(),
    categoryId,
    after,
    limit: EVENT_PAGE_SIZE[scope],
  })
}
