import { describe, expect, it, vi } from 'vitest'

// The store's "Load more" read, watched: the action hands it only a bookmark it checked
const findAfter = vi.hoisted(() => vi.fn(async () => ({ items: [], nextCursor: null, total: 0 })))
vi.mock('./data/adapter', () => ({ newsAdapter: { posts: { findAfter } } }))

import { loadMorePosts } from './actions'

const CURSOR = '2026-10-19T14:30:00.000Z|42'

describe('loadMorePosts', () => {
  it('passes a valid bookmark to the store, with the page size', async () => {
    await loadMorePosts(CURSOR)
    expect(findAfter).toHaveBeenCalledWith({ after: CURSOR, limit: 12 })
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
