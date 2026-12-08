// Server-only entry: the composition root. It binds the use cases to the Payload adapter and
// exports them, and the components pages render (decision 0026 §1.4 and §3.2). React's per-request
// memo and Next.js's draft mode stay here, at the edge, out of the use cases.
import 'server-only'

import { draftMode } from 'next/headers'
import { cache, createElement, type ComponentProps } from 'react'

import type { EventStore, EventWindow } from './domain/ports'
import { eventsAdapter } from './data/adapter'
import * as filterMenu from './application/findEventFilterMenu'
import * as eventPage from './application/findEventPage'
import * as thisWeek from './application/findEventsThisWeek'
import * as upcoming from './application/findUpcomingEvents'
import { EventListPage as EventList } from './ui/EventListPage'

const { events: store, preview, categories, toThisWeekRequest } = eventsAdapter

/**
 * One window read per request: two rows or blocks asking the same share it. React's memo matches
 * arguments by identity, so the question is keyed by its values.
 */
const windowOnce = cache((key: string) => store.findInWindow(JSON.parse(key) as EventWindow))
const windowKey = (query: EventWindow) =>
  JSON.stringify({
    from: query.from,
    until: query.until,
    source: query.source,
    limit: query.limit,
    ...(query.source === 'category' && { categoryId: query.categoryId }),
  })

/** The store as the use cases get it, with the window memo. */
const events: EventStore = { ...store, findInWindow: (query) => windowOnce(windowKey(query)) }

/** The filter row, read once per request: the layout, the page and its metadata share it. */
export const findEventFilterMenu = cache(() => filterMenu.findEventFilterMenu(events, categories))

export const findEventCategory = (slug: unknown) =>
  filterMenu.findEventCategory(findEventFilterMenu, slug)

export const findEventPage = (...args: DropFirst<Parameters<typeof eventPage.findEventPage>>) =>
  eventPage.findEventPage(events, ...args)

export const findEventsThisWeek = (block: Parameters<typeof toThisWeekRequest>[0]) =>
  thisWeek.findEventsThisWeek(events, toThisWeekRequest(block))

export const findUpcomingEvents = (options?: Parameters<typeof upcoming.findUpcomingEvents>[1]) =>
  upcoming.findUpcomingEvents(events, options)

/**
 * The event at `slug`, or `null`, read once per request (the page and its metadata): in draft
 * mode, the editor's preview of its latest draft; otherwise what a visitor may see.
 */
export const getEventBySlug = cache(async (slug: string) =>
  (await draftMode()).isEnabled ? preview.getBySlug(slug) : events.getBySlug(slug),
)

/** Every event's address and last edit, for static pages and the sitemap. */
export const listEventSlugs = () => events.listSlugs()

/** A no-JavaScript page of a listing, with its events read. */
export async function EventListPage(props: Omit<ComponentProps<typeof EventList>, 'events'>) {
  const page = await findEventPage(props.scope, props.page, props.category)
  return createElement(EventList, { ...props, events: page })
}

type DropFirst<T extends unknown[]> = T extends [unknown, ...infer Rest] ? Rest : never

export { eventByline, eventHeaderProps } from './ui/eventHeader'
export { eventJsonLd } from './ui/eventJsonLd'
export { EventFilters } from './ui/EventFilters.client'
export { EventLocation } from './ui/EventLocation'
export { EventsOverview } from './ui/EventsOverview'
export { EventsThisWeek } from './ui/EventsThisWeek'
export { OfficialAgenda } from './ui/OfficialAgenda'
export { SidebarEvents } from './ui/SidebarEvents'
