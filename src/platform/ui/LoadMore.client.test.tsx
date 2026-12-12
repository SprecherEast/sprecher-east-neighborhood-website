// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FeedMore, FeedPage } from '@/platform/lib'

import { useLoadMore } from './LoadMore.client'

afterEach(cleanup)

type Item = { id: number }

const firstPage = (nextCursor: string | null): FeedPage<Item> => ({
  items: [{ id: 1 }, { id: 2 }],
  page: 3,
  pageCount: 5,
  total: 10,
  pageSize: 2,
  nextCursor,
})

describe('useLoadMore', () => {
  it('sends the cursor each load returned, not a page number (#125)', async () => {
    const load = vi
      .fn<(cursor: string) => Promise<FeedMore<Item>>>()
      .mockResolvedValueOnce({ items: [{ id: 3 }], nextCursor: 'after-3', total: 9 })
      .mockResolvedValueOnce({ items: [{ id: 4 }], nextCursor: null, total: 9 })
    const { result } = renderHook(() => useLoadMore(firstPage('after-2'), load))

    await act(() => result.current.loadMore())
    await act(() => result.current.loadMore())

    expect(load.mock.calls).toEqual([['after-2'], ['after-3']])
    expect(result.current.items.map((item) => item.id)).toEqual([1, 2, 3, 4])
    expect(result.current.total).toBe(9)
    expect(result.current.hasMore).toBe(false)
  })

  it('drops an item it already shows', async () => {
    const load = vi.fn(async () => ({
      items: [{ id: 2 }, { id: 3 }],
      nextCursor: null,
      total: 3,
    }))
    const { result } = renderHook(() => useLoadMore(firstPage('after-2'), load))

    await act(() => result.current.loadMore())

    expect(result.current.items.map((item) => item.id)).toEqual([1, 2, 3])
  })

  it('links the numbered page after what is loaded, for readers without JavaScript', async () => {
    const load = vi.fn(async () => ({ items: [{ id: 3 }], nextCursor: 'after-3', total: 10 }))
    const { result } = renderHook(() => useLoadMore(firstPage('after-2'), load))
    // Page 3 of 2 a page starts at the fifth item
    expect(result.current.firstItemNumber).toBe(5)
    expect(result.current.nextPage).toBe(4)

    await act(() => result.current.loadMore())

    expect(result.current.nextPage).toBe(5)
  })

  it('loads nothing after the last page', async () => {
    const load = vi.fn<(cursor: string) => Promise<FeedMore<Item>>>()
    const { result } = renderHook(() => useLoadMore(firstPage(null), load))

    await act(() => result.current.loadMore())

    expect(result.current.hasMore).toBe(false)
    expect(load).not.toHaveBeenCalled()
  })
})
