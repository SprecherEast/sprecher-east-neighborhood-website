import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The store's "Load more" read, watched: the action hands it only a bookmark it checked
const findAfter = vi.hoisted(() => vi.fn(async () => ({ items: [], nextCursor: null, total: 0 })))
vi.mock('./data/adapter', () => ({ newsAdapter: { posts: { findAfter } } }))

import { loadMorePosts } from './actions'

const CURSOR = '2026-10-19T14:30:00.000Z|42'

// Today in the site timezone, as the action reads it at the edge (#1817)
const NOW = new Date('2026-12-09T05:30:00.000Z') // 11:30 PM on Dec 8 in Madison
const TODAY = '2026-12-08T00:00:00.000Z'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

describe('loadMorePosts', () => {
  it('passes a valid bookmark to the store, for the News list today, with the page size', async () => {
    await loadMorePosts(CURSOR)
    expect(findAfter).toHaveBeenCalledWith({
      shelf: 'current',
      today: TODAY,
      after: CURSOR,
      limit: 12,
    })
  })

  it('goes on in Past news when the feed is Past news (#1817)', async () => {
    await loadMorePosts(CURSOR, 'past')
    expect(findAfter).toHaveBeenLastCalledWith({
      shelf: 'past',
      today: TODAY,
      after: CURSOR,
      limit: 12,
    })
  })

  it.each([
    ['an unknown shelf', 'upcoming'],
    ['a Payload query for a shelf', { activeUntil: { exists: true } }],
  ])('refuses %s without querying', async (_label, shelf) => {
    findAfter.mockClear()
    await expect(loadMorePosts(CURSOR, shelf)).rejects.toThrow('Invalid request')
    expect(findAfter).not.toHaveBeenCalled()
  })

  it.each([
    ['a page number instead of a cursor', 2],
    ['a bad date', 'not-a-date|1'],
    ['an extra field', `${CURSOR}|1`],
    ['a cursor that is too long', `${CURSOR}${'0'.repeat(64)}`],
    ['a Payload query', { publishedAt: { exists: true } }],
  ])('refuses %s without querying', async (_label, cursor) => {
    findAfter.mockClear()
    await expect(loadMorePosts(cursor)).rejects.toThrow('Invalid request')
    expect(findAfter).not.toHaveBeenCalled()
  })
})
