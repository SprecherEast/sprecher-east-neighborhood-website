import type { Payload } from 'payload'

import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'

import {
  describeEventStoreContract,
  type EventStoreHarness,
} from '../testing/eventStoreContract'

/**
 * The Payload adapter against the Events read port's contract, on in-memory SQLite. A hidden
 * event is a draft that was never published; an unpublished edit is a newer draft of a published one.
 */
async function payloadHarness(): Promise<EventStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { events: eventStore } = (await import('./adapter')).eventsAdapter
  const write = { overrideAccess: true, context: NO_REVALIDATE }

  return {
    async seed({ events, categories = [] }) {
      for (const collection of ['events', 'categories'] as const) {
        await payload.delete({ collection, where: { id: { exists: true } }, ...write })
      }
      const categoryIds: Record<string, string> = {}
      for (const { key, title } of categories) {
        const data = { title, slug: key }
        const { id } = await payload.create({ collection: 'categories', data, ...write })
        categoryIds[key] = toItemId(id)
      }
      const eventIds: Record<string, string> = {}
      for (const event of events) {
        const data = {
          title: event.slug,
          slug: event.slug,
          date: event.date,
          cancelled: event.cancelled ?? false,
          officialBody: event.officialBody ?? null,
          categories: (event.categories ?? []).flatMap((key) => toStoredId(categoryIds[key] ?? '') ?? []),
          _status: event.hidden ? ('draft' as const) : ('published' as const),
        }
        const { id } = await payload.create({ collection: 'events', data, ...write })
        eventIds[event.slug] = toItemId(id)
        // A later edit saved as a draft, not published
        if (event.unpublishedEdit) {
          const edit = { ...event.unpublishedEdit, _status: 'draft' as const }
          await payload.update({ collection: 'events', id, data: edit, draft: true, ...write })
        }
      }
      return {
        store: eventStore,
        eventIds,
        categoryIds,
        async remove(slug) {
          await payload.delete({ collection: 'events', where: { slug: { equals: slug } }, ...write })
        },
      }
    },
  }
}

describeEventStoreContract('the Payload adapter', payloadHarness)
