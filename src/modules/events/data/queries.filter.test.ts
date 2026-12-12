import type { Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'
import { toItemId } from '@/platform/payload/storedId'
import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'
import { expectEveryItemOnce, readListing } from '@/platform/payload/testing/readListing'

import type { CategoryStore } from '@/platform/lib/categorized'

import type { EventStore } from '../domain/ports'
import type { EventScope } from '../domain/scope'
import { listingReader } from '../testing/listingReader'

/**
 * Filtering /events by category (#122) on in-memory SQLite: the filter row offers the categories
 * with published events and counts them right, and a filtered listing, "Load more" included,
 * holds exactly that category's published events, skipping and leaking none.
 */

const { firstPage, pageAfter, filterMenu } = listingReader(
  () => events,
  () => categories,
)

let payload: Payload
let events: EventStore
let categories: CategoryStore

const TODAY = '2026-06-15T00:00:00.000Z'
const DAY_MS = 86_400_000
const day = (offset: number) => new Date(Date.parse(TODAY) + offset * DAY_MS).toISOString()

beforeAll(async () => {
  ;({ payload } = await bootPayload())
  ;({ events, categories } = (await import('./adapter')).eventsAdapter)
}, 60_000)

/** The stored ids, for writing; the store gives and takes them as `ItemId` (`id`). */
const ids: Record<'civic' | 'parks' | 'family' | 'unused', number> = {
  civic: 0,
  parks: 0,
  family: 0,
  unused: 0,
}
const id = (key: keyof typeof ids): ItemId => toItemId(ids[key])
let created = 0

async function createEvent(date: string, categoryIds: number[], published = true) {
  created += 1
  return payload.create({
    collection: 'events',
    data: {
      title: `Event ${created}`,
      slug: `event-${created}`,
      date,
      categories: categoryIds,
      _status: published ? 'published' : 'draft',
    },
    overrideAccess: true,
    context: NO_REVALIDATE,
  })
}

beforeEach(async () => {
  for (const collection of ['events', 'categories'] as const) {
    await payload.delete({
      collection,
      where: { id: { exists: true } },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
  }
  // "Parks" is created first, so the row's title order isn't the creation order
  for (const [key, title] of [
    ['parks', 'Parks'],
    ['civic', 'Civic'],
    ['family', 'Family'],
    ['unused', 'Unused'],
  ] as const) {
    const category = await payload.create({
      collection: 'categories',
      data: { title, slug: key },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
    ids[key] = category.id
  }

  // Civic: 15 upcoming (12 a page) and 11 past (9 a page), some on shared days, some also Parks
  for (let i = 0; i < 15; i++) {
    await createEvent(day(Math.floor(i / 2)), i % 4 === 0 ? [ids.parks, ids.civic] : [ids.civic])
  }
  for (let i = 0; i < 11; i++) await createEvent(day(-1 - Math.floor(i / 2)), [ids.civic])
  // Parks only, interleaved with the civic days; and events with no category
  for (const offset of [0, 1, 3, -2, -4]) await createEvent(day(offset), [ids.parks])
  for (const offset of [2, -3]) await createEvent(day(offset), [])
  // Drafts: a Family event only drafts have, and civic drafts among the civic days
  await createEvent(day(5), [ids.family], false)
  for (const offset of [1, 4, -2]) await createEvent(day(offset), [ids.civic], false)
}, 60_000)

/** The published events of `category` in the listing now, in its order. */
async function listingNow(scope: EventScope, categoryId: number): Promise<ItemId[]> {
  const { docs } = await payload.find({
    collection: 'events',
    pagination: false,
    sort: scope === 'upcoming' ? ['date', 'id'] : ['-date', '-id'],
    where: {
      and: [
        { _status: { equals: 'published' } },
        scope === 'upcoming' ? { date: { greater_than_equal: TODAY } } : { date: { less_than: TODAY } },
        { categories: { in: [categoryId] } },
      ],
    },
    select: {},
    overrideAccess: true,
  })
  return docs.map((doc) => toItemId(doc.id))
}

function read(
  scope: EventScope,
  categoryId: ItemId,
  between?: (onScreen: ItemId[]) => Promise<void>,
) {
  return readListing({
    first: () => firstPage(scope, TODAY, categoryId),
    after: (cursor) => pageAfter(scope, cursor, TODAY, categoryId),
    between,
  })
}

describe('the filter row', () => {
  it('offers the categories with published events, by title, with their counts', async () => {
    const menu = await filterMenu(TODAY)

    expect(menu.all).toEqual({ upcoming: 15 + 3 + 1, past: 11 + 2 + 1 })
    expect(menu.categories).toEqual([
      { id: id('civic'), slug: 'civic', title: 'Civic', counts: { upcoming: 15, past: 11 } },
      { id: id('parks'), slug: 'parks', title: 'Parks', counts: { upcoming: 4 + 3, past: 2 } },
    ])
  })

  it('offers nothing when no published event has a category', async () => {
    await payload.update({
      collection: 'events',
      where: { id: { exists: true } },
      data: { categories: [] },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
    expect((await filterMenu(TODAY)).categories).toEqual([])
  })
})

describe('the "Load more" lookup of a filter', () => {
  it('finds a category by its exact slug, and nothing for any other', async () => {
    expect(await categories.findIdBySlug('civic')).toBe(id('civic'))
    expect(await categories.findIdBySlug('unused')).toBe(id('unused'))
    expect(await categories.findIdBySlug('civ')).toBeNull()
    expect(await categories.findIdBySlug('no-such-category')).toBeNull()
  })

  it('lists nothing for a category without published events', async () => {
    const { items } = await firstPage('upcoming', TODAY, id('family'))
    expect(items).toEqual([])
  })
})

describe.each<EventScope>(['upcoming', 'past'])('the %s listing of one category', (scope) => {
  it('holds only its published events, with the right count, across "Load more"', async () => {
    const first = await firstPage(scope, TODAY, id('civic'))
    const listing = await listingNow(scope, ids.civic)

    expect(first.total).toBe(scope === 'upcoming' ? 15 : 11)
    expect(first.total).toBe(listing.length)
    expect(first.nextCursor).not.toBeNull()
    const seen = await read(scope, id('civic'))
    expect(seen.ids).toEqual(listing)
  })

  it('counts the category in "Load more" answers too', async () => {
    const { nextCursor } = await firstPage(scope, TODAY, id('civic'))
    const after = await pageAfter(scope, nextCursor, TODAY, id('civic'))
    expect(after.total).toBe((await listingNow(scope, ids.civic)).length)
  })

  it('stays in the category after a cursor from the unfiltered listing', async () => {
    const unfiltered = await firstPage(scope, TODAY)
    const { items } = await pageAfter(scope, unfiltered.nextCursor, TODAY, id('parks'))
    const parks = await listingNow(scope, ids.parks)
    expect(items.every((item) => parks.includes(item.id))).toBe(true)
  })

  it.each<[string, (onScreen: ItemId[]) => Promise<ItemId>]>([
    [
      'unpublishing an event on screen',
      async (onScreen) =>
        toItemId(
          (
            await payload.update({
              collection: 'events',
              id: onScreen[2] ?? '',
              data: { _status: 'draft' },
              overrideAccess: true,
              context: NO_REVALIDATE,
            })
          ).id,
        ),
    ],
    [
      'taking an event on screen out of the category',
      async (onScreen) =>
        toItemId(
          (
            await payload.update({
              collection: 'events',
              id: onScreen[1] ?? '',
              data: { categories: [ids.parks] },
              overrideAccess: true,
              context: NO_REVALIDATE,
            })
          ).id,
        ),
    ],
    [
      'publishing an event of another category among those not loaded yet',
      async () =>
        toItemId((await createEvent(scope === 'upcoming' ? day(7) : day(-5), [ids.parks])).id),
    ],
    [
      'publishing an event of the category among those not loaded yet',
      async () =>
        toItemId((await createEvent(scope === 'upcoming' ? day(7) : day(-5), [ids.civic])).id),
    ],
  ])('skips and leaks nothing after %s', async (_label, change) => {
    let changed: ItemId | undefined
    const seen = await read(scope, id('civic'), async (onScreen) => {
      changed = await change(onScreen)
    })
    const listing = await listingNow(scope, ids.civic)
    expectEveryItemOnce(seen, listing, changed)
    // Nothing loaded after page 1 is outside the category or unpublished
    const loaded = seen.ids.slice(seen.onScreen.length)
    expect(loaded.filter((id) => !listing.includes(id))).toEqual([])
  })
})
