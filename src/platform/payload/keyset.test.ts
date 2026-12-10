import { describe, expect, it } from 'vitest'

import { afterCursor, keysetSort, toFeedPage } from './keyset'

const DAY = '2026-10-19T00:00:00.000Z'

describe('keysetSort', () => {
  it('sorts by the field, then the id, both the same way', () => {
    expect(keysetSort('date', 'asc')).toEqual(['date', 'id'])
    expect(keysetSort('publishedAt', 'desc')).toEqual(['-publishedAt', '-id'])
  })
})

describe('afterCursor', () => {
  it('ascending: a later date, or the same date and a later id', () => {
    expect(afterCursor('date', 'asc', { key: DAY, id: 5 })).toEqual({
      or: [
        { date: { greater_than: DAY } },
        { and: [{ date: { equals: DAY } }, { id: { greater_than: 5 } }] },
      ],
    })
  })

  it('descending: an earlier date, the same date and a lower id, or no date (they sort last)', () => {
    expect(afterCursor('publishedAt', 'desc', { key: DAY, id: 5 })).toEqual({
      or: [
        { publishedAt: { less_than: DAY } },
        { and: [{ publishedAt: { equals: DAY } }, { id: { less_than: 5 } }] },
        { publishedAt: { exists: false } },
      ],
    })
  })

  it('ascending after an item with no date: the others without one, then every dated item', () => {
    expect(afterCursor('date', 'asc', { key: null, id: 5 })).toEqual({
      or: [
        { and: [{ date: { exists: false } }, { id: { greater_than: 5 } }] },
        { date: { exists: true } },
      ],
    })
  })

  it('descending after an item with no date: only the others without one remain', () => {
    expect(afterCursor('publishedAt', 'desc', { key: null, id: 5 })).toEqual({
      and: [{ publishedAt: { exists: false } }, { id: { less_than: 5 } }],
    })
  })
})

describe('toFeedPage', () => {
  const found = (docs: { id: number; date: string | null }[], hasNextPage: boolean) => ({
    docs,
    page: 2,
    totalPages: 3,
    totalDocs: 7,
    hasNextPage,
  })

  it("names Payload's paginated result in the kernel's words, each item mapped", () => {
    const result = found([{ id: 5, date: DAY }], false)
    expect(
      toFeedPage(result, { pageSize: 3, sortKey: (doc) => doc.date, map: (doc) => doc.id }),
    ).toEqual({
      items: [5],
      page: 2,
      pageCount: 3,
      total: 7,
      pageSize: 3,
      nextCursor: null,
    })
  })

  it('continues after the last item when there is more', () => {
    const page = toFeedPage(found([{ id: 5, date: DAY }], true), {
      pageSize: 1,
      sortKey: (doc) => doc.date,
      map: (doc) => doc.id,
    })
    expect(page.nextCursor).toEqual(expect.any(String))
  })

  it('counts a result with no page number as the first page', () => {
    const result = { ...found([], false), page: undefined }
    expect(toFeedPage(result, { pageSize: 3, sortKey: () => null, map: (doc) => doc }).page).toBe(1)
  })
})
