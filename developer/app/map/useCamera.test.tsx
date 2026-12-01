// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { GraphHandle } from './graphTypes'
import { useCamera } from './useCamera'

describe('useCamera', () => {
  it('frames again into the room a resize leaves, even after the reader has panned, and wakes the drawing', () => {
    vi.useFakeTimers()
    const fit = vi.fn()
    const graph = { current: { fit } as unknown as GraphHandle }
    const wake = vi.fn()
    const { result } = renderHook(() =>
      useCamera({
        graph,
        view: { nodes: [], links: [] },
        selectedId: null,
        focus: null,
        drill: 'd',
        motion: false,
        wake,
        freeRoom: () => ({ x: 0, y: 0, w: 400, h: 800 }),
      }),
    )
    act(() => vi.runAllTimers())
    fit.mockClear()
    wake.mockClear()
    act(() => result.current.onReaderMove())
    act(() => result.current.onResize())
    expect(fit).toHaveBeenCalledTimes(1)
    expect(wake).toHaveBeenCalled()
    vi.useRealTimers()
  })
})
