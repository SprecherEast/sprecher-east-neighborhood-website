import { expect } from 'vitest'

import { toEventBookmark, type EventBookmark } from '../../domain/bookmark'
import type { EventListing, EventStore } from '../../domain/ports'
import type { EventScope } from '../../domain/scope'
import type { EventSummary } from '../../domain/types'
import type { SeedEvent } from '../eventStoreContract'

/** What the contract's cases share: the day they run on, the events they store, and how they read. */

/** The day the cases run on, as a store gets it: the site-timezone date at midnight UTC. */
export const TODAY = '2026-06-15T00:00:00.000Z'
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
/** A day `offset` days from TODAY as a window bound: midnight UTC. */
export const midnight = (offset: number) =>
  new Date(Date.parse(TODAY) + offset * DAY_MS).toISOString()
/** An event's date `offset` days from TODAY, as the admin's date picker saves it: noon UTC. */
export const day = (offset: number) =>
  new Date(Date.parse(TODAY) + offset * DAY_MS + 12 * HOUR_MS).toISOString()

export const slugs = (events: readonly Pick<EventSummary, 'slug'>[]) =>
  events.map(({ slug }) => slug)

/** The events in a listing's order, by slug: date, then id, both in the scope's direction. */
export function inOrder(events: SeedEvent[], ids: Record<string, number>, scope: EventScope) {
  const sign = scope === 'upcoming' ? 1 : -1
  return [...events]
    .sort((a, b) =>
      a.date === b.date
        ? sign * ((ids[a.slug] ?? 0) - (ids[b.slug] ?? 0))
        : sign * (a.date < b.date ? -1 : 1),
    )
    .map(({ slug }) => slug)
}

/** Every page of a listing: page 1, then "Load more" from each bookmark until none is left. */
export async function readAll(store: EventStore, listing: EventListing, limit: number) {
  const first = await store.findPage({ ...listing, page: 1, limit })
  const seen = [...first.docs]
  let bookmark: EventBookmark | null = toEventBookmark(first.nextCursor)
  while (bookmark) {
    const more = await store.findAfter({ ...listing, after: bookmark, limit })
    expect(more.totalDocs).toBe(first.totalDocs)
    seen.push(...more.docs)
    bookmark = toEventBookmark(more.nextCursor)
  }
  return seen
}

// Created out of date order, so ids don't follow dates
export const SHUFFLED: SeedEvent[] = [
  { slug: 'in-ten-days', date: day(10) },
  { slug: 'tomorrow', date: day(1) },
  { slug: 'last-week', date: day(-7) },
  { slug: 'in-three-days-b', date: day(3) },
  { slug: 'today', date: day(0) },
  { slug: 'yesterday', date: day(-1) },
  { slug: 'in-three-days-a', date: day(3) },
  { slug: 'last-week-b', date: day(-7) },
  { slug: 'in-three-days-c', date: day(3) },
]
