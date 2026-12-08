import { cursorAfterLast, parseCursor } from '@/platform/lib'

import type { EventCategoryEntry, EventListing, EventStore } from '../domain/ports'
import { eventPlace } from '../domain/place'
import { EVENT_SCOPE_ORDER } from '../domain/scope'
import type { EventDetail, EventSummary } from '../domain/types'

/**
 * An in-memory store of events, for tests of the use cases: it holds only events a visitor may
 * see, as the port promises, and the contract tests (`eventStoreContract.ts`) hold it to the real
 * store's behavior.
 */

/** An event as the fake holds it: what its page shows, and when it was last edited. */
export type StoredFakeEvent = EventDetail & { updatedAt?: string }

/** An event with every field a test doesn't care about left empty. */
export function fakeEvent(
  fields: Pick<EventDetail, 'id' | 'slug' | 'date'> & Partial<StoredFakeEvent>,
): StoredFakeEvent {
  const base = {
    title: fields.slug,
    timeStart: null,
    timeEnd: null,
    cancelled: false,
    officialBody: null,
    categories: [],
    description: null,
    locationName: null,
    locationType: null,
    locationAddress: null,
    mapsHref: null,
    registrationUrl: null,
    agendaUrl: null,
    content: null,
    backdrop: null,
    meta: { title: null, description: null, image: null },
    image: null,
    ...fields,
  }
  return { ...base, place: fields.place ?? eventPlace(base) }
}

/** What a card shows of an event: the summary fields, its place named without the address. */
function toSummary(event: StoredFakeEvent): EventSummary {
  const { id, slug, title, date, timeStart, timeEnd, cancelled, officialBody } = event
  const { categories, description, locationName, locationType, image } = event
  return {
    ...{ id, slug, title, date, timeStart, timeEnd, cancelled, officialBody, categories },
    ...{ description, locationName, image },
    place: eventPlace({ locationType, locationName }),
  }
}

/** Date, then id, both in `order`: the total order every listing runs in. */
const compare = (order: 'asc' | 'desc') => (a: EventSummary, b: EventSummary) => {
  const sign = order === 'asc' ? 1 : -1
  return sign * (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1)
}

const inCategory = (event: StoredFakeEvent, categoryId?: number) =>
  categoryId === undefined || event.categories.some(({ id }) => id === categoryId)

/** A store of `events` and `categories`, all visible to a visitor. */
export function inMemoryEventStore({
  events = [],
  categories = [],
}: {
  events?: readonly StoredFakeEvent[]
  categories?: readonly EventCategoryEntry[]
} = {}): EventStore {
  const listing = ({ scope, today, categoryId }: EventListing) =>
    events
      .filter((event) => (scope === 'upcoming' ? event.date >= today : event.date < today))
      .filter((event) => inCategory(event, categoryId))
      .map(toSummary)
      .sort(compare(EVENT_SCOPE_ORDER[scope]))

  return {
    async findPage({ page, limit, ...query }) {
      const all = listing(query)
      const docs = all.slice((page - 1) * limit, page * limit)
      const hasMore = page * limit < all.length
      return {
        docs,
        page,
        // An empty listing still has its one, empty, page
        totalPages: Math.max(1, Math.ceil(all.length / limit)),
        totalDocs: all.length,
        limit,
        nextCursor: cursorAfterLast(docs, (doc) => doc.date, hasMore),
      }
    },

    async findAfter({ after, limit, ...query }) {
      const cursor = parseCursor(after)
      if (!cursor) throw new Error('Not a bookmark this store made')
      const all = listing(query)
      const order = compare(EVENT_SCOPE_ORDER[query.scope])
      const mark = { id: cursor.id, date: cursor.key ?? '' } as EventSummary
      const rest = all.filter((event) => order(event, mark) > 0)
      const docs = rest.slice(0, limit)
      const nextCursor = cursorAfterLast(docs, (doc) => doc.date, rest.length > limit)
      return { docs, nextCursor, totalDocs: all.length }
    },

    async findUpcoming({ today, limit, excludeId }) {
      const upcoming = listing({ scope: 'upcoming', today })
      return upcoming.filter(({ id }) => id !== excludeId).slice(0, limit)
    },

    async findInWindow(query) {
      const { from, until, source, limit } = query
      const categoryId = query.source === 'category' ? query.categoryId : undefined
      return listing({ scope: 'upcoming', today: from, categoryId })
        .filter(({ date }) => date < until)
        .filter(({ officialBody }) => source !== 'official' || officialBody !== null)
        .slice(0, limit)
    },

    async getBySlug(slug) {
      const event = events.find((candidate) => candidate.slug === slug)
      if (!event) return null
      const { updatedAt: _updatedAt, ...detail } = event
      return detail
    },

    async listSlugs() {
      return events.map(({ slug, updatedAt }) => ({
        slug,
        updatedAt: updatedAt ?? '2026-01-01T00:00:00.000Z',
      }))
    },

    async listCategoryIds(query) {
      return listing(query).map(({ categories: refs }) => refs.map(({ id }) => id))
    },

    async findCategories(ids) {
      return categories.filter(({ id }) => ids.includes(id))
    },

    async findCategoryIdBySlug(slug) {
      return categories.find((category) => category.slug === slug)?.id ?? null
    },
  }
}
