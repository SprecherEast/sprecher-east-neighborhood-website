import { startOfToday } from '@/platform/lib/timezone'

import type { EventStore } from '../domain/ports'
import {
  clampWhole,
  THIS_WEEK_LIMITS,
  toEventsThisWeekProps,
  windowEnd,
  type EventsThisWeekProps,
  type ThisWeekRequest,
} from '../domain/thisWeek'
import type { EventSummary } from '../domain/types'

/**
 * The "this week" strip of a page (#122), ready to draw: each row's events from today (site time)
 * for the block's number of days, all rows loaded at once. A row with no query (its category is
 * gone) lists nothing and is hidden.
 */
export async function findEventsThisWeek(
  events: Pick<EventStore, 'findInWindow'>,
  request: ThisWeekRequest,
  today: string = startOfToday(),
): Promise<EventsThisWeekProps> {
  const until = windowEnd(today, clampWhole(request.days, THIS_WEEK_LIMITS.days))
  const rows = request.rows.slice(0, THIS_WEEK_LIMITS.rows.max)

  const eventsByRow = await Promise.all(
    rows.map(({ query }): Promise<EventSummary[]> => {
      if (!query) return Promise.resolve([])
      const categoryId = query.source === 'category' ? query.categoryId : undefined
      return events.findInWindow(today, until, query.source, query.limit, categoryId)
    }),
  )

  return toEventsThisWeekProps({ ...request, rows }, eventsByRow)
}
