import type { ItemId } from '@/platform/lib'

import { categoryTitle } from './categories'
import { eventsHref, isCategorySlug } from './filters'
import type { EventSummary } from './types'

/*
 * The "this week" strip (#122): a page-builder block that shows the next few days of events in
 * rows, such as "Coming up", "Civic and official" and "Family". Its block config is in
 * `cms/eventsThisWeekBlock.ts`; the Payload adapter turns a stored block into a `ThisWeekRequest`
 * (`toThisWeekRequest`), and `toEventsThisWeekProps` builds these props from it.
 */

/** The bounds editors may set, shared by the block's fields and the use case. */
export const THIS_WEEK_LIMITS = {
  days: { min: 1, max: 31, default: 7 },
  rows: { max: 4 },
  limit: { min: 1, max: 6, default: 3 },
} as const

export const THIS_WEEK_DEFAULT_HEADING = 'This week in Sprecher East'

/**
 * Which events a row lists: every upcoming event in the window, the official meetings
 * (`officialBody` set), or one category's events.
 */
export const THIS_WEEK_SOURCES = ['all', 'official', 'category'] as const

export type ThisWeekSource = (typeof THIS_WEEK_SOURCES)[number]

/** What one row asks the store for (#122). */
export type WindowRowQuery =
  | { source: Exclude<ThisWeekSource, 'category'>; limit: number }
  | { source: 'category'; categoryId: ItemId; limit: number }

/** Where a row's "See all" link goes. */
export type SeeAllLink = { href: string; label: string }

/**
 * One row as the editor set it: its title, what it lists (`null` for a category row whose category
 * is gone or was never picked: it lists nothing, so it is hidden), and its "See all" link.
 */
export type ThisWeekRowRequest = { title: string; query: WindowRowQuery | null; seeAll: SeeAllLink }

/** The strip as the editor set it, before any event is read. */
export type ThisWeekRequest = {
  id?: string | null
  heading?: string | null
  days?: number | null
  rows: ThisWeekRowRequest[]
}

/** What the empty strip says when no row has an event. */
export const THIS_WEEK_EMPTY_MESSAGE = 'Nothing on the calendar this week.'

/** One row of the strip: its title, its events, and where its "See all" link goes. */
export type EventsThisWeekRow = {
  title: string
  events: EventSummary[]
  seeAll: SeeAllLink
}

/**
 * The strip as it draws: the rows that have events, in the editor's order. No rows means the
 * empty state, with the link to every event.
 */
export type EventsThisWeekProps = {
  id?: string
  heading: string
  rows: EventsThisWeekRow[]
  allEventsHref: string
}

const DAY_MS = 86_400_000

/** `value` as a whole number within `min` and `max`, or `fallback` when it isn't a number. */
export function clampWhole(
  value: number | null | undefined,
  { min, max, default: fallback }: { min: number; max: number; default: number },
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

/**
 * The end of the window, exclusive: `days` days after `today`, so `days` 7 holds today and the six
 * days after it. `today` is the site-timezone date as midnight UTC (`startOfToday()`), so adding
 * whole days never crosses a timezone boundary, and an event saved at any time of its day falls
 * in the window of that day.
 */
export function windowEnd(today: string, days: number): string {
  return new Date(Date.parse(today) + days * DAY_MS).toISOString()
}

const SEE_ALL_EVENTS: SeeAllLink = { href: eventsHref(), label: 'See all events' }

/**
 * Where a row's "See all" goes: its category's page, or /events with no category or one whose slug
 * can't be a URL.
 */
export function thisWeekSeeAll(category: { slug: string; title: string } | null): SeeAllLink {
  if (!category || !isCategorySlug(category.slug)) return { ...SEE_ALL_EVENTS }
  return {
    href: eventsHref(category.slug),
    label: `See all ${categoryTitle(category.title)} events`,
  }
}

/**
 * The strip as it draws (#122), from the request and each row's events, in the rows' order. A row
 * with no events is left out; with none left, the strip shows its empty state.
 */
export function toEventsThisWeekProps(
  { id, heading, rows }: Pick<ThisWeekRequest, 'id' | 'heading' | 'rows'>,
  eventsByRow: readonly (readonly EventSummary[])[],
): EventsThisWeekProps {
  return {
    ...(id && { id }),
    heading: heading?.trim() || THIS_WEEK_DEFAULT_HEADING,
    rows: rows.flatMap((row, index): EventsThisWeekRow[] => {
      const events = eventsByRow[index] ?? []
      return events.length > 0
        ? [{ title: row.title, events: [...events], seeAll: row.seeAll }]
        : []
    }),
    allEventsHref: SEE_ALL_EVENTS.href,
  }
}
