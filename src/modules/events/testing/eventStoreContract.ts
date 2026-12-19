import { afterEach, beforeAll, describe, vi } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { OfficialBody } from '../domain/officialMeetings'
import type { EventStore } from '../domain/ports'
import { describeListings } from './contract/listings'
import { describePagingAndLookups } from './contract/pagingAndLookups'

/*
 * The Events read port's contract (decision 0026 §3.2, #1777): one suite, run against every store
 * of events, so the in-memory fake the use-case tests rely on behaves as the real store does on
 * what matters: only events a visitor may see, their order, dates and the site timezone, paging,
 * and a slug no visible event has. No case names the store it runs on; the cases are in
 * `contract/listings.ts` (visible events only, order, dates and the timezone) and
 * `contract/pagingAndLookups.ts` (paging, a missing slug, each event's category ids; the categories
 * themselves are the content base's, held to `src/platform/lib/testing/categoryStoreContract.ts`).
 * Runners: `testing/inMemoryEventStore.test.ts` (the fake) and `data/eventStore.test.ts` (the real
 * store).
 */

/** A category to file events under; its slug is `key`. */
export type SeedCategory = { key: string; title: string }

/**
 * An event to store. `hidden` is one a visitor may not see (a draft, say): the store keeps it the
 * way it keeps such events, and the contract says it never comes back.
 */
export type SeedEvent = {
  slug: string
  date: string
  hidden?: boolean
  cancelled?: boolean
  officialBody?: OfficialBody | null
  /** Category keys */
  categories?: string[]
  /**
   * For a published event: a later edit saved but not published (a draft of it). A visitor still
   * sees the published version, so a store holding only what a visitor may see ignores it.
   */
  unpublishedEdit?: { title: string; date: string }
}

export type Seeded = {
  store: EventStore
  /** The id the store gave each event, by slug (hidden ones too) */
  eventIds: Record<string, ItemId>
  /** The id the store gave each category, by key */
  categoryIds: Record<string, ItemId>
  /** Takes the event at `slug` off the site, as deleting it does, between two reads */
  remove(slug: string): Promise<void>
}

/** A store under test: `seed` replaces every event and category it holds with these. */
export type EventStoreHarness = {
  seed(data: { events: SeedEvent[]; categories?: SeedCategory[] }): Promise<Seeded>
}

/** Runs the contract against the store `setup` gives. */
export function describeEventStoreContract(name: string, setup: () => Promise<EventStoreHarness>) {
  describe(`the Events read port: ${name}`, () => {
    let harness: EventStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    afterEach(() => {
      vi.useRealTimers()
    })

    describeListings(() => harness)
    describePagingAndLookups(() => harness)
  })
}
