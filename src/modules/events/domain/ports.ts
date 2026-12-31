import type {
  CategoryStore,
  EventChanges,
  EventDraft,
  FeedMore,
  FeedPage,
  ItemId,
  SuggestedEvent,
  Suggestions,
} from '@/platform/lib'

import type { EventBookmark } from './bookmark'
import type { EventScope } from './scope'
import type { ThisWeekRequest, WindowRowQuery } from './thisWeek'
import type { EventDetail, EventSitemapEntry, EventSummary } from './types'

/*
 * The Events read port (decision 0026 §3.2): what the use cases ask of a store of events, in their
 * own words. A store holds the events a visitor may see, and only those: drafts, versions and
 * publishing stay inside the store that keeps them, and editor preview is the Payload adapter's
 * business, not this contract's. The contract tests (`testing/eventStoreContract.ts`) hold every
 * store to it.
 *
 * Dates: `today` (and a window's bounds) are the site-timezone date at midnight UTC
 * (`startOfToday()`); an event's `date` falls on its day in UTC (the admin's date picker saves
 * noon). So an event stays upcoming until midnight in Madison. The use cases take `today` as an
 * argument and never read the clock: the composition root (`server.ts`, `actions.ts`) does (#1827).
 *
 * Ids (an event's, a category's) are the kernel's opaque `ItemId`: the use cases only hand back an
 * id a store gave, and a store treats an id it never gave as naming nothing, never as an error.
 * Paging results are the kernel's `FeedPage` and `FeedMore`, in the site's own words (#1826).
 */

/** A listing: the upcoming or past events as of `today`, in one category when `categoryId` is given. */
export type EventListing = {
  scope: EventScope
  today: string
  categoryId?: ItemId
}

/** A "this week" row's question: its window, and which events it lists (#122). */
export type EventWindow = { from: string; until: string } & WindowRowQuery

export type EventStore = {
  /**
   * Page `page` of a listing, `limit` a page (its `pageSize`). Upcoming runs soonest first, past
   * most recent first, and events on the same day in the order they were added, in the same
   * direction, so the order is total.
   */
  findPage(query: EventListing & { page: number; limit: number }): Promise<FeedPage<EventSummary>>

  /**
   * The `limit` events of a listing that follow `after`, a bookmark this store returned, in the
   * listing's order; and how many the whole listing holds now. An event that left the listing
   * meanwhile makes it skip and repeat nothing else (#125).
   */
  findAfter(
    query: EventListing & { after: EventBookmark; limit: number },
  ): Promise<FeedMore<EventSummary>>

  /** The next `limit` upcoming events as of `today`, soonest first, leaving out `excludeId`. */
  findUpcoming(query: { today: string; limit: number; excludeId?: ItemId }): Promise<EventSummary[]>

  /**
   * At most `limit` events dated from `from` up to, not including, `until`, soonest first: every
   * one for `all`, official meetings for `official`, category `categoryId`'s for `category`.
   */
  findInWindow(query: EventWindow): Promise<EventSummary[]>

  /** The event at `slug`, or `null` when no event a visitor may see has it. */
  getBySlug(slug: string): Promise<EventDetail | null>

  /**
   * The slug of the event a visitor may see with this `id`, or `null` for a draft, an event taken
   * back, a deleted one and an id the store never gave. Another area's redirect asks it to land a
   * visitor on an event (#1919); the address is made at the edge (`ui/eventsHref.ts`).
   */
  findSlug(id: ItemId): Promise<string | null>

  /** Every event's slug and last edit, for static pages and the sitemap. */
  listSlugs(): Promise<EventSitemapEntry[]>

  /**
   * The filter menu's input: each event in the listing, as the ids of its categories. The
   * categories themselves are the shared content base's, read through its `CategoryStore`.
   */
  listCategoryIds(listing: EventListing): Promise<ItemId[][]>
}

/**
 * The editor's preview: one event by slug, as its latest edit stands, drafts included. Not a
 * visitor's view, so not part of `EventStore`: only the composition root uses it, when the request
 * is a preview.
 */
export type EventPreviewStore = Pick<EventStore, 'getBySlug'>

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its stores, the
 * content base's categories on the same storage (`CategoryStore`, the kernel's port, #1778), and the
 * translator of the stored "this week" block (`Stored`, the adapter's own shape) into the use
 * case's request. `data/adapter.ts` exports exactly one value of this type, and nothing else.
 */
export type EventsAdapter<Stored> = {
  events: EventStore
  preview: EventPreviewStore
  categories: CategoryStore
  toThisWeekRequest(block: Stored): ThisWeekRequest
}

/**
 * The suggestion port (#1871): how AI agent access files a suggested event and acts on one the
 * owner names, in the contract's own words (`src/platform/lib/suggestions.ts`). `cms/suggestions.ts`
 * binds the Payload store to it.
 */
export type EventSuggestions = Suggestions<SuggestedEvent, EventDraft, EventChanges>
