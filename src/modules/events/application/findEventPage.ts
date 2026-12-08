import type { FeedPage } from '@/platform/lib'
import { startOfToday } from '@/platform/lib/timezone'

import type { EventCategoryFilter } from '../domain/filters'
import type { EventStore } from '../domain/ports'
import { EVENT_PAGE_SIZE, type EventScope } from '../domain/scope'
import type { EventSummary } from '../domain/types'

/**
 * One page of the upcoming or past listing, as of today in the site timezone, in `category` when
 * one is given (a category `findEventCategory` found, #122).
 */
export function findEventPage(
  events: Pick<EventStore, 'findPage'>,
  scope: EventScope,
  page: number,
  category?: EventCategoryFilter | null,
): Promise<FeedPage<EventSummary>> {
  return events.findPage({
    scope,
    today: startOfToday(),
    categoryId: category?.id,
    page,
    limit: EVENT_PAGE_SIZE[scope],
  })
}
