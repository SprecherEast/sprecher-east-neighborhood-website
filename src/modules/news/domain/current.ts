/*
 * "Current until" (#1817): an editor may give a post the last day it is current news. Through that
 * day it is on the News list; from the next day on, it is Past news, and keeps its own address.
 * A post with no day is current for good. Days are read in the site's time zone: `today` is the
 * site-timezone date as midnight UTC (`startOfToday()`), which the composition root reads.
 */

/** The two shelves a post can be on: the News list's current posts, or Past news. */
export const NEWS_SHELVES = ['current', 'past'] as const
export type NewsShelf = (typeof NEWS_SHELVES)[number]

/** Whether a value, as a request sends it, names a shelf. */
export const isNewsShelf = (value: unknown): value is NewsShelf =>
  NEWS_SHELVES.some((shelf) => shelf === value)

/**
 * "Current until" as the day the editor picked, `YYYY-MM-DD` (#1817). The admin's day-only picker
 * stores noon on that day and an agent may send midnight UTC; either way the date part is the day.
 */
export const toDay = (stored: string | null | undefined): string | null =>
  stored?.slice(0, 10) || null

/**
 * Whether a post current until `currentUntil` (a `YYYY-MM-DD` day, or `null` for no end) is
 * current on `today`: through that day, and not from the next.
 */
export const isCurrentOn = (currentUntil: string | null, today: string): boolean =>
  currentUntil === null || currentUntil >= today.slice(0, 10)

/** The shelf a post is on, on `today`. */
export const shelfOn = (currentUntil: string | null, today: string): NewsShelf =>
  isCurrentOn(currentUntil, today) ? 'current' : 'past'
