// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
  FOLLOW_LIMIT_MS,
  beginNavigation,
  clearNavigations,
  followNavigation,
  settleNavigations,
  useNavigationPending,
} from './navigationPending.client'

afterEach(() => {
  clearNavigations()
  cleanup()
})

describe('navigationPending', () => {
  it('is pending from the start of a page move until it ends', () => {
    const { result } = renderHook(() => useNavigationPending())
    expect(result.current).toBe(false)
    let end = () => {}
    act(() => {
      end = beginNavigation()
    })
    expect(result.current).toBe(true)
    act(() => end())
    expect(result.current).toBe(false)
  })

  it('stays pending while any move is still on its way', () => {
    const { result } = renderHook(() => useNavigationPending())
    let first = () => {}
    let second = () => {}
    act(() => {
      first = beginNavigation()
      second = beginNavigation()
    })
    act(() => first())
    expect(result.current).toBe(true)
    act(() => second())
    expect(result.current).toBe(false)
  })

  it('forgets every move when cleared, and a late end changes nothing', () => {
    const { result } = renderHook(() => useNavigationPending())
    let end = () => {}
    act(() => {
      end = beginNavigation()
    })
    act(() => clearNavigations())
    expect(result.current).toBe(false)
    act(() => {
      end()
      end()
    })
    expect(result.current).toBe(false)
    let next = () => {}
    act(() => {
      next = beginNavigation()
    })
    expect(result.current).toBe(true)
    act(() => next())
  })

  it('ends a followed move once the address changes, and not before', () => {
    const { result } = renderHook(() => useNavigationPending())
    act(() => followNavigation('https://example.test/', '/events', 0))
    act(() => settleNavigations('https://example.test/', 500))
    expect(result.current).toBe(true)
    act(() => settleNavigations('https://example.test/events', 900))
    expect(result.current).toBe(false)
  })

  it('ends a followed move whose address never changes after the limit', () => {
    const { result } = renderHook(() => useNavigationPending())
    act(() => followNavigation('https://example.test/', '/events', 0))
    act(() => settleNavigations('https://example.test/', FOLLOW_LIMIT_MS - 1))
    expect(result.current).toBe(true)
    act(() => settleNavigations('https://example.test/', FOLLOW_LIMIT_MS))
    expect(result.current).toBe(false)
  })

  it('starts no move for a link to the page already open, which would never change the address', () => {
    const { result } = renderHook(() => useNavigationPending())
    act(() => followNavigation('https://example.test/events', '/events', 0))
    act(() => followNavigation('https://example.test/events', '/events/', 0))
    act(() => followNavigation('https://example.test/events', 'https://example.test/events', 0))
    expect(result.current).toBe(false)
    act(() => followNavigation('https://example.test/events', '/events?type=walks', 0))
    expect(result.current).toBe(true)
  })

  it('leaves a move its starter ends alone when the address changes', () => {
    const { result } = renderHook(() => useNavigationPending())
    let end = () => {}
    act(() => {
      end = beginNavigation()
    })
    act(() => settleNavigations('https://example.test/elsewhere', FOLLOW_LIMIT_MS * 2))
    expect(result.current).toBe(true)
    act(() => end())
  })
})
