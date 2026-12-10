import { cursorAfterLast, parseCursor, type ItemId } from '@/platform/lib'

import type { EventListing, EventStore } from '../domain/ports'
import { eventPlace } from '../domain/place'
import { EVENT_SCOPE_ORDER } from '../domain/scope'
import type { EventDetail, EventSummary } from '../domain/types'

/**
 * An in-memory store of events, for tests of the use cases: it holds only events a visitor may
 * see, as the port promises, and the contract tests (`eventStoreContract.ts`) hold it to the real
 * store's behavior. Like the real store, it gives ids as whole numbers written as text and orders
 * events on the same day by that number; an id it never gave names nothing.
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

/** The number this store keeps behind an id it gave. */
const stored = (id: ItemId) => Number(id)

type Position = Pick<EventSummary, 'id' | 'date'>

/** Date, then id, both in `order`: the total order every listing runs in. */
const compare = (order: 'asc' | 'desc') => (a: Position, b: Position) => {
  const sign = order === 'asc' ? 1 : -1
  return sign * (a.date === b.date ? stored(a.id) - stored(b.id) : a.date < b.date ? -1 : 1)
}

/** The bookmark after the last of `items`, in the kernel's cursor form, when more follow. */
const bookmarkAfter = (items: readonly EventSummary[], hasMore: boolean) =>
  cursorAfterLast(
    items.map(({ id, date }) => ({ id: stored(id), date })),
    (item) => item.date,
    hasMore,
  )

const inCategory = (event: StoredFakeEvent, categoryId?: ItemId) =>
  categoryId === undefined || event.categories.some(({ id }) => id === categoryId)

/**
 * A store of `events`, all visible to a visitor. Their categories are the content base's: a test
 * gives those to `inMemoryCategoryStore` (`src/platform/lib/testing/`).
 */
export function inMemoryEventStore({
  events = [],
}: {
  events?: readonly StoredFakeEvent[]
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
      const items = all.slice((page - 1) * limit, page * limit)
      return {
        items,
        page,
        // An empty listing still has its one, empty, page
        pageCount: Math.max(1, Math.ceil(all.length / limit)),
        total: all.length,
        pageSize: limit,
        nextCursor: bookmarkAfter(items, page * limit < all.length),
      }
    },

    async findAfter({ after, limit, ...query }) {
      const cursor = parseCursor(after)
      if (!cursor) throw new Error('Not a bookmark this store made')
      const all = listing(query)
      const order = compare(EVENT_SCOPE_ORDER[query.scope])
      const mark = { id: String(cursor.id), date: cursor.key ?? '' }
      const rest = all.filter((event) => order(event, mark) > 0)
      const items = rest.slice(0, limit)
      return { items, nextCursor: bookmarkAfter(items, rest.length > limit), total: all.length }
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
  }
}
