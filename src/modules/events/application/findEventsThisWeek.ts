import type { EventStore } from '../domain/ports'
import {
  clampWhole,
  THIS_WEEK_LIMITS,
  toThisWeekEvents,
  windowEnd,
  type ThisWeekEvents,
  type ThisWeekRequest,
} from '../domain/thisWeek'
import type { EventSummary } from '../domain/types'

/**
 * The "this week" strip of a page (#122): each row's events from `today` for the block's number of
 * days, all rows loaded at once. A row with no query (its category is gone) lists nothing and is
 * hidden.
 */
export async function findEventsThisWeek(
  events: Pick<EventStore, 'findInWindow'>,
  today: string,
  request: ThisWeekRequest,
): Promise<ThisWeekEvents> {
  const until = windowEnd(today, clampWhole(request.days, THIS_WEEK_LIMITS.days))
  const rows = request.rows.slice(0, THIS_WEEK_LIMITS.rows.max)

  const eventsByRow = await Promise.all(
    rows.map(({ query }): Promise<EventSummary[]> =>
      query ? events.findInWindow({ from: today, until, ...query }) : Promise.resolve([]),
    ),
  )

  return toThisWeekEvents({ ...request, rows }, eventsByRow)
}
