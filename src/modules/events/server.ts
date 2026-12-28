// Server-only entry: the composition root. It binds the use cases to the Payload adapter and
// exports them, and the components pages render (decision 0026 §1.4 and §3.2). The per-request memo
// (`platform/service/next`), Next.js's draft mode and the clock (today in the site timezone) stay
// here, at the edge, out of the use cases; so do the screens' props, made from what the use cases
// return (#1827).
import 'server-only'

import { draftMode } from 'next/headers'
import { createElement, type ComponentProps } from 'react'

import type { ItemId } from '@/platform/lib'
import { startOfToday } from '@/platform/lib/timezone'
import { oncePerRequest, oncePerRequestByValue } from '@/platform/service/next'

import type { EventStore } from './domain/ports'
import { eventsAdapter } from './data/adapter'
import * as filterMenu from './application/findEventFilterMenu'
import * as eventPage from './application/findEventPage'
import * as thisWeek from './application/findEventsThisWeek'
import * as upcoming from './application/findUpcomingEvents'
import { EventListPage as EventList } from './ui/EventListPage'
import { eventAddress } from './ui/eventsHref'
import { toEventsThisWeekProps } from './ui/thisWeekProps'

const { events: store, preview, categories, toThisWeekRequest } = eventsAdapter

/**
 * The store as the use cases get it, with one window read per request: two rows or blocks asking
 * the same question share it.
 */
const events: EventStore = {
  ...store,
  findInWindow: oncePerRequestByValue((query) => store.findInWindow(query)),
}

/** The filter row, read once per request: the layout, the page and its metadata share it. */
export const findEventFilterMenu = oncePerRequest(() =>
  filterMenu.findEventFilterMenu(events, categories, startOfToday()),
)

export const findEventCategory = (slug: unknown) =>
  filterMenu.findEventCategory(findEventFilterMenu, slug)

export const findEventPage = (...args: AfterToday<Parameters<typeof eventPage.findEventPage>>) =>
  eventPage.findEventPage(events, startOfToday(), ...args)

/** A page's "this week" strip, ready to draw. */
export const findEventsThisWeek = async (block: Parameters<typeof toThisWeekRequest>[0]) =>
  toEventsThisWeekProps(
    await thisWeek.findEventsThisWeek(events, startOfToday(), toThisWeekRequest(block)),
  )

export const findUpcomingEvents = (options?: Parameters<typeof upcoming.findUpcomingEvents>[2]) =>
  upcoming.findUpcomingEvents(events, startOfToday(), options)

/**
 * The event at `slug`, or `null`, read once per request (the page and its metadata): in draft
 * mode, the editor's preview of its latest draft; otherwise what a visitor may see.
 */
export const getEventBySlug = oncePerRequest(async (slug: string) =>
  (await draftMode()).isEnabled ? preview.getBySlug(slug) : events.getBySlug(slug),
)

/**
 * The address of the event with `id` as a visitor may see it, or `null` for a draft, a deleted
 * event or an id no event has: how another area's redirect lands a visitor on an event (#1919).
 */
export const findEventAddress = async (id: ItemId) => eventAddress(await events.findSlug(id))

/** Every event's address and last edit, for static pages and the sitemap. */
export const listEventSlugs = () => events.listSlugs()

/** A no-JavaScript page of a listing, with its events read. */
export async function EventListPage(props: Omit<ComponentProps<typeof EventList>, 'events'>) {
  const page = await findEventPage(props.scope, props.page, props.category)
  return createElement(EventList, { ...props, events: page })
}

/** A use case's arguments after the store and today, which the root supplies. */
type AfterToday<T extends unknown[]> = T extends [unknown, string, ...infer Rest] ? Rest : never

export { eventByline, eventHeaderProps } from './ui/eventHeader'
export { eventJsonLd } from './ui/eventJsonLd'
export { eventHref } from './ui/eventsHref'
export { eventListTitle } from './ui/listingLabels'
export { EventFilters } from './ui/EventFilters.client'
export { EventLocation } from './ui/EventLocation'
export { EventsOverview } from './ui/EventsOverview'
export { EventsThisWeek } from './ui/EventsThisWeek'
export { OfficialAgenda } from './ui/OfficialAgenda'
export { SidebarEvents } from './ui/SidebarEvents'
