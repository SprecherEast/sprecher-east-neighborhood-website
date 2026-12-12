import type { ItemId } from '@/platform/lib'

import type { EventScope } from './scope'

/**
 * Filtering /events by category (#122). The filters are the categories that have published events,
 * read from the CMS; each one is a page of its own, so a filter is a plain link that works without
 * JavaScript and every filtered view is cached like /events. The pages' addresses and the row's
 * wording are the screens' (`ui/eventsHref.ts`, `ui/listingLabels.ts`, #1827).
 */

/** How many published events a listing holds in each scope. */
export type EventCounts = Record<EventScope, number>

/** A category /events can be filtered by, with how many published events it has. */
export type EventCategoryFilter = {
  id: ItemId
  slug: string
  title: string
  counts: EventCounts
}

/** The filter row: every category with published events, and the counts without a filter. */
export type EventFilterMenu = {
  all: EventCounts
  categories: EventCategoryFilter[]
}

/** Longest category slug a URL or a client request may carry: a sanity bound, as `MAX_PAGE` is. */
const MAX_SLUG_LENGTH = 64

/**
 * Whether `value` has the shape of a category slug: what Payload's `slugify` writes (lower-case
 * letters, digits, `-` and `_`), at most 64 characters. It's the check before any lookup; only a
 * slug of an existing category ever reaches a query, as that category's id.
 */
export function isCategorySlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_SLUG_LENGTH && /^[a-z0-9_-]+$/.test(value)
}

/** The category with `slug` among `filters`, or `null` when no listed category has it. */
export function findFilter(
  filters: readonly EventCategoryFilter[],
  slug: unknown,
): EventCategoryFilter | null {
  if (!isCategorySlug(slug)) return null
  return filters.find((filter) => filter.slug === slug) ?? null
}
