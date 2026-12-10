import { categoryTitle } from './categories'
import { isCategorySlug, type EventCounts, type EventFilterMenu } from './filters'
import type { CategoryEntry, ItemId } from '@/platform/lib'
import { EVENT_SCOPES, type EventScope } from './scope'

/** Each event in each listing, as the ids of its categories: what the filter row is counted from. */
export type CategoryIdsByScope = Record<EventScope, readonly (readonly ItemId[])[]>

/** How many events of each listing each category id has. */
export function countByCategory(byScope: CategoryIdsByScope): Map<ItemId, EventCounts> {
  const counts = new Map<ItemId, EventCounts>()
  for (const scope of EVENT_SCOPES) {
    for (const ids of byScope[scope]) {
      for (const id of ids) {
        const entry = counts.get(id) ?? { upcoming: 0, past: 0 }
        entry[scope] += 1
        counts.set(id, entry)
      }
    }
  }
  return counts
}

// Character by character, as SQLite's default collation orders the titles
const byTitle = (a: { title: string }, b: { title: string }) =>
  a.title < b.title ? -1 : a.title > b.title ? 1 : 0

/**
 * The filter row of /events (#122): the categories at least one event has, upcoming or past,
 * sorted by title, with their counts, and the counts of the whole listing. A category whose slug
 * doesn't fit `isCategorySlug` (one typed by hand) is left out, since its page couldn't be
 * addressed; one with no events (a category only posts use, #362) isn't offered.
 */
export function toEventFilterMenu(
  byScope: CategoryIdsByScope,
  categories: readonly CategoryEntry[],
): EventFilterMenu {
  const counts = countByCategory(byScope)
  return {
    all: { upcoming: byScope.upcoming.length, past: byScope.past.length },
    categories: [...categories].sort(byTitle).flatMap(({ id, slug, title }) => {
      const found = counts.get(id)
      return found && isCategorySlug(slug)
        ? [{ id, slug, title: categoryTitle(title), counts: found }]
        : []
    }),
  }
}
