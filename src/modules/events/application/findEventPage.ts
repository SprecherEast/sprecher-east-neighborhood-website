import type { FeedPage } from '@/platform/lib'

import type { EventCategoryFilter } from '../domain/filters'
import type { EventStore } from '../domain/ports'
import { EVENT_PAGE_SIZE, type EventScope } from '../domain/scope'
import type { EventSummary } from '../domain/types'

/**
 * One page of the upcoming or past listing, as of `today`, in `category` when one is given (a
 * category `findEventCategory` found, #122).
 */
export function findEventPage(
  events: Pick<EventStore, 'findPage'>,
  today: string,
  scope: EventScope,
  page: number,
  category?: EventCategoryFilter | null,
): Promise<FeedPage<EventSummary>> {
  return events.findPage({
    scope,
    today,
    categoryId: category?.id,
    page,
    limit: EVENT_PAGE_SIZE[scope],
  })
}
