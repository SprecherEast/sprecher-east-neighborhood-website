import type { Payload } from 'payload'

import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'

import {
  describeEventStoreContract,
  type EventStoreHarness,
} from '../testing/eventStoreContract'

/**
 * The Payload adapter against the Events read port's contract, on in-memory SQLite. A hidden
 * event is a draft that was never published.
 */
async function payloadHarness(): Promise<EventStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { eventStore } = await import('./adapter')
  const write = { overrideAccess: true, context: NO_REVALIDATE }

  return {
    async seed({ events, categories = [] }) {
      for (const collection of ['events', 'categories'] as const) {
        await payload.delete({ collection, where: { id: { exists: true } }, ...write })
      }
      const categoryIds: Record<string, number> = {}
      for (const { key, title } of categories) {
        const data = { title, slug: key }
        categoryIds[key] = (await payload.create({ collection: 'categories', data, ...write })).id
      }
      const eventIds: Record<string, number> = {}
      for (const event of events) {
        const data = {
          title: event.slug,
          slug: event.slug,
          date: event.date,
          cancelled: event.cancelled ?? false,
          officialBody: event.officialBody ?? null,
          categories: (event.categories ?? []).map((key) => categoryIds[key] ?? 0),
          _status: event.hidden ? ('draft' as const) : ('published' as const),
        }
        eventIds[event.slug] = (await payload.create({ collection: 'events', data, ...write })).id
      }
      return { store: eventStore, eventIds, categoryIds }
    },
  }
}

describeEventStoreContract('the Payload adapter', payloadHarness)
