import type { ItemId } from '@/platform/lib'
import { startOfToday } from '@/platform/lib/timezone'

import type { EventStore } from '../domain/ports'
import type { EventSummary } from '../domain/types'

/** How many upcoming events a sidebar lists. */
const SIDEBAR_COUNT = 3

/** The next few upcoming events, for a sidebar; `excludeId` leaves out the event being shown. */
export function findUpcomingEvents(
  events: Pick<EventStore, 'findUpcoming'>,
  { limit = SIDEBAR_COUNT, excludeId }: { limit?: number; excludeId?: ItemId } = {},
): Promise<EventSummary[]> {
  return events.findUpcoming({ today: startOfToday(), limit, excludeId })
}
