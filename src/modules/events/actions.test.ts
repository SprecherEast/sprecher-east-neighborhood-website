import { beforeEach, describe, expect, it, vi } from 'vitest'

// One category, Civic (id '3'), in stores whose reads are watched; the action looks a slug up in the
// content base's categories directly, never through the whole filter row
const { eventStore, categoryStore } = vi.hoisted(() => ({
  eventStore: {
    findAfter: vi.fn(async () => ({ items: [], nextCursor: null, total: 0 })),
    listCategoryIds: vi.fn(),
  },
  categoryStore: {
    findIdBySlug: vi.fn(async (slug: string) => (slug === 'civic' ? '3' : null)),
    findByIds: vi.fn(),
  },
}))
vi.mock('./data/adapter', () => ({
  eventsAdapter: { events: eventStore, categories: categoryStore },
}))
// Today in the site timezone, read by the action at the edge and handed to the use case (#1827)
const TODAY = vi.hoisted(() => '2026-10-20T00:00:00.000Z')
vi.mock('@/platform/lib/timezone', () => ({ startOfToday: () => TODAY }))
const { findAfter, listCategoryIds } = eventStore
const { findIdBySlug: findCategoryIdBySlug, findByIds } = categoryStore

import { loadMoreEvents } from './actions'

const CURSOR = '2026-10-19T00:00:00.000Z|42'

beforeEach(() => {
  vi.clearAllMocks()
})

/** What the store was asked: the listing after the bookmark, as of today, in the right category. */
const asked = (scope: string, categoryId?: string) =>
  expect.objectContaining({
    scope,
    today: TODAY,
    after: CURSOR,
    categoryId,
    limit: scope === 'past' ? 9 : 12,
  })

describe('loadMoreEvents', () => {
  it('passes a valid scope and bookmark to the store', async () => {
    await loadMoreEvents('past', CURSOR)
    expect(findAfter).toHaveBeenCalledWith(asked('past'))
  })

  it('loads every event when the filter is null', async () => {
    await loadMoreEvents('upcoming', CURSOR, null)
    expect(findAfter).toHaveBeenCalledWith(asked('upcoming'))
    expect(findCategoryIdBySlug).not.toHaveBeenCalled()
  })

  it('keeps the filter: passes the id of the category found for its slug (#122)', async () => {
    await loadMoreEvents('upcoming', CURSOR, 'civic')
    expect(findAfter).toHaveBeenCalledWith(asked('upcoming', '3'))
    // One lookup of the slug, not the whole filter row, on every click
    expect(findCategoryIdBySlug).toHaveBeenCalledOnce()
    expect(listCategoryIds).not.toHaveBeenCalled()
    expect(findByIds).not.toHaveBeenCalled()
  })

  it.each([
    ['a page number instead of a cursor', 'upcoming', 2],
    ['a bad date', 'upcoming', '2026-02-30T00:00:00.000Z|1'],
    ['an extra field', 'upcoming', `${CURSOR}|1`],
    ['a cursor that is too long', 'upcoming', `${CURSOR}${'0'.repeat(64)}`],
    ['a Payload query', 'upcoming', { date: { exists: true } }],
    ['an unknown scope', 'all', CURSOR],
  ])('refuses %s without querying', async (_label, scope, cursor) => {
    await expect(loadMoreEvents(scope, cursor)).rejects.toThrow('Invalid request')
    expect(findAfter).not.toHaveBeenCalled()
  })

  it.each<[string, unknown]>([
    ['a slug no category has', 'family'],
    ['a category id', 3],
    ['a category id as text', '3'],
    ['a Payload query', { in: [3] }],
    ['an undefined filter sent explicitly as a string', 'undefined'],
  ])('refuses a filter that is %s', async (_label, category) => {
    await expect(loadMoreEvents('upcoming', CURSOR, category)).rejects.toThrow('Invalid request')
    expect(findAfter).not.toHaveBeenCalled()
  })

  it('refuses a malformed filter before reading the categories', async () => {
    await expect(loadMoreEvents('upcoming', CURSOR, 'Civic; drop')).rejects.toThrow(
      'Invalid request',
    )
    expect(findCategoryIdBySlug).not.toHaveBeenCalled()
  })
})
