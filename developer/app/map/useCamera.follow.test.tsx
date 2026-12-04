// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GraphHandle } from './graphTypes'
import { useCamera } from './useCamera'
import type { ViewNode } from './view'

const PART = { id: 'p1', level: 'part', x: 10, y: 10, radius: 4 } as unknown as ViewNode

describe('useCamera, following', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('holds the follow for the selection flight’s own 900 ms, not a plain move’s', () => {
    const fit = vi.fn()
    const graph = {
      current: { fit, toScreen: () => ({ x: 100, y: 100 }) } as unknown as GraphHandle,
    }
    const { result, rerender } = renderHook(
      ({ selectedId }: { selectedId: string | null }) =>
        useCamera({
          graph,
          view: { nodes: [PART], links: [] },
          selectedId,
          focus: null,
          drill: 'd',
          roomKey: 'r',
          motion: true,
          wake: () => undefined,
          freeRoom: () => ({ x: 0, y: 0, w: 400, h: 800 }),
        }),
      { initialProps: { selectedId: null } as { selectedId: string | null } },
    )
    act(() => vi.advanceTimersByTime(5000))
    rerender({ selectedId: 'p1' })
    // the flight starts 80 ms after the selection and lasts 900 ms: at 880 ms it still runs, at 1030 ms it is over
    act(() => vi.advanceTimersByTime(880))
    fit.mockClear()
    act(() => result.current.onTick())
    expect(fit).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(150))
    act(() => result.current.onTick())
    expect(fit.mock.calls.filter((c) => c[0] === 0)).toHaveLength(1)
  })
})
