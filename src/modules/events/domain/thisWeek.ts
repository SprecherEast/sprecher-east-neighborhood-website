import type { ItemId } from '@/platform/lib'

import type { EventSummary } from './types'

/*
 * The "this week" strip (#122): a page-builder block that shows the next few days of events in
 * rows, such as "Coming up", "Civic and official" and "Family". Its block config is in
 * `cms/eventsThisWeekBlock.ts`; the Payload adapter turns a stored block into a `ThisWeekRequest`
 * (`toThisWeekRequest`), and `toThisWeekEvents` keeps the rows that have events. The screen's
 * props, its links and its wording are made from those rows in `ui/thisWeekProps.ts` (#1827).
 */

/** The bounds editors may set, shared by the block's fields and the use case. */
export const THIS_WEEK_LIMITS = {
  days: { min: 1, max: 31, default: 7 },
  rows: { max: 4 },
  limit: { min: 1, max: 6, default: 3 },
} as const

/**
 * The block's default heading: the CMS field's default value (`cms/` reads it from here) and what a
 * blank heading shows. Its wording moving to the CMS is the issue on text from the CMS.
 */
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

/** The category a category row lists, as the editor picked it. */
export type ThisWeekCategory = { slug: string; title: string }

/**
 * One row as the editor set it: its title, what it lists (`null` for a category row whose category
 * is gone or was never picked: it lists nothing, so it is hidden), and the category it lists
 * (`null` for every other row, and for a category row whose category isn't loaded).
 */
export type ThisWeekRowRequest = {
  title: string
  query: WindowRowQuery | null
  category: ThisWeekCategory | null
}

/** The strip as the editor set it, before any event is read. */
export type ThisWeekRequest = {
  id?: string | null
  heading?: string | null
  days?: number | null
  rows: ThisWeekRowRequest[]
}

/** One row of the strip: its title, the category it lists, and its events. */
export type ThisWeekRow = {
  title: string
  category: ThisWeekCategory | null
  events: EventSummary[]
}

/** The strip's rows that have events, in the editor's order; none means the strip is empty. */
export type ThisWeekEvents = {
  id?: string
  heading: string
  rows: ThisWeekRow[]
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

/**
 * The strip (#122), from the request and each row's events, in the rows' order. A row with no
 * events is left out; with none left, the strip is empty. A blank heading takes the default.
 */
export function toThisWeekEvents(
  { id, heading, rows }: Pick<ThisWeekRequest, 'id' | 'heading' | 'rows'>,
  eventsByRow: readonly (readonly EventSummary[])[],
): ThisWeekEvents {
  return {
    ...(id && { id }),
    heading: heading?.trim() || THIS_WEEK_DEFAULT_HEADING,
    rows: rows.flatMap(({ title, category }, index): ThisWeekRow[] => {
      const events = eventsByRow[index] ?? []
      return events.length > 0 ? [{ title, category, events: [...events] }] : []
    }),
  }
}
