import type { EventCounts } from '../domain/filters'
import type { EventScope } from '../domain/scope'

/* What the listings say: the filter row's count line and a list page's heading (#122, #1827). */

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/**
 * What the filter row says and announces: "Showing 9 Civic events: 4 upcoming and 5 past", or
 * without a category "Showing all 20 events: 8 upcoming and 12 past".
 */
export function describeEventCounts(categoryTitle: string | null, counts: EventCounts): string {
  const noun = categoryTitle ? `${categoryTitle} event` : 'event'
  const total = plural(counts.upcoming + counts.past, noun, `${noun}s`)
  const split = `${counts.upcoming} upcoming and ${counts.past} past`
  return categoryTitle ? `Showing ${total}: ${split}` : `Showing all ${total}: ${split}`
}

/** The heading of a no-JavaScript list page: "Upcoming Events", "Past Civic Events". */
export function eventListTitle(scope: EventScope, categoryTitle?: string | null): string {
  const when = scope === 'upcoming' ? 'Upcoming' : 'Past'
  return categoryTitle ? `${when} ${categoryTitle} Events` : `${when} Events`
}
