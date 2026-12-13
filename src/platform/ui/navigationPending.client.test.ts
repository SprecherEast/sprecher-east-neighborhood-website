// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { beginNavigation, clearNavigations, useNavigationPending } from './navigationPending.client'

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
})
