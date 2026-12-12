import type { ItemId } from '@/platform/lib'

import type { EventStore } from '../domain/ports'
import type { EventSummary } from '../domain/types'

/** How many upcoming events a sidebar lists. */
const SIDEBAR_COUNT = 3

/** The next few events from `today`, for a sidebar; `excludeId` leaves out the event shown. */
export function findUpcomingEvents(
  events: Pick<EventStore, 'findUpcoming'>,
  today: string,
  { limit = SIDEBAR_COUNT, excludeId }: { limit?: number; excludeId?: ItemId } = {},
): Promise<EventSummary[]> {
  return events.findUpcoming({ today, limit, excludeId })
}
