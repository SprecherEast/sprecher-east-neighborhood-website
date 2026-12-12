import { categoryTitle } from '../domain/categories'
import { isCategorySlug } from '../domain/filters'
import type { ThisWeekCategory, ThisWeekEvents } from '../domain/thisWeek'
import type { EventSummary } from '../domain/types'
import { eventsHref } from './eventsHref'

/*
 * The "this week" strip as it draws (#122): the use case's rows (`ThisWeekEvents`) with each row's
 * "See all" link and the strip's wording, made here at the edge so the core holds no address or
 * label (#1827).
 */

/** Where a row's "See all" link goes, and what it says. */
export type SeeAllLink = { href: string; label: string }

/** One row of the strip: its title, its events, and its "See all" link. */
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

/** What the empty strip says when no row has an event. */
export const THIS_WEEK_EMPTY_MESSAGE = 'Nothing on the calendar this week.'

/** The link to every event: a row's "See all" without a category, and the empty strip's. */
export const SEE_ALL_EVENTS: SeeAllLink = { href: eventsHref(), label: 'See all events' }

/**
 * Where a row's "See all" goes: its category's page, or /events with no category or one whose slug
 * can't be a URL.
 */
export function thisWeekSeeAll(category: ThisWeekCategory | null): SeeAllLink {
  if (!category || !isCategorySlug(category.slug)) return { ...SEE_ALL_EVENTS }
  return {
    href: eventsHref(category.slug),
    label: `See all ${categoryTitle(category.title)} events`,
  }
}

/** The strip's props, from the rows the use case found. */
export function toEventsThisWeekProps({ rows, ...strip }: ThisWeekEvents): EventsThisWeekProps {
  return {
    ...strip,
    rows: rows.map(({ title, events, category }) => ({
      title,
      events,
      seeAll: thisWeekSeeAll(category),
    })),
    allEventsHref: SEE_ALL_EVENTS.href,
  }
}
