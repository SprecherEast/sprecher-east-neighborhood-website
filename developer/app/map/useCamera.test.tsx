// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GraphHandle } from './graphTypes'
import { useCamera } from './useCamera'
import type { ViewNode } from './view'

const PART = { id: 'p1', level: 'part', x: 10, y: 10, radius: 4 } as unknown as ViewNode

/** The camera over one part, with the part on screen at `at` and a free room of 400 × 800 from the top left. */
function setUp(
  selectedId: string | null,
  at = { x: 100, y: 100 },
  room = { current: { x: 0, y: 0, w: 400, h: 800 } },
) {
  const fit = vi.fn()
  const graph = { current: { fit, toScreen: () => at } as unknown as GraphHandle }
  const wake = vi.fn()
  const hook = renderHook(
    ({ roomKey }) =>
      useCamera({
        graph,
        view: { nodes: [PART], links: [] },
        selectedId,
        focus: null,
        drill: 'd',
        roomKey,
        motion: false,
        wake,
        freeRoom: () => room.current,
      }),
    { initialProps: { roomKey: 'open' } },
  )
  act(() => vi.runAllTimers())
  fit.mockClear()
  wake.mockClear()
  return { fit, wake, ...hook }
}

describe('useCamera', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('frames again into the room a resize leaves, and wakes the drawing', () => {
    const { fit, wake, result } = setUp(null)
    act(() => result.current.onResize())
    expect(fit).toHaveBeenCalledTimes(1)
    expect(wake).toHaveBeenCalled()
  })

  it('wakes the drawing and frames again when the room changes with no resize (a phone sheet folded)', () => {
    const { fit, wake, rerender } = setUp('p1')
    rerender({ roomKey: 'reduced' })
    expect(wake).toHaveBeenCalled()
    expect(fit).toHaveBeenCalledTimes(1)
  })

  it("keeps the reader's view on a resize while the part in focus stays in the free room", () => {
    const { fit, wake, result } = setUp('p1', { x: 200, y: 300 })
    act(() => result.current.onReaderMove())
    act(() => result.current.onResize())
    expect(wake).toHaveBeenCalled()
    expect(fit).not.toHaveBeenCalled()
  })

  it('frames the part again after a pan when the resize would leave it hidden', () => {
    const { fit, result } = setUp('p1', { x: 520, y: 300 })
    act(() => result.current.onReaderMove())
    act(() => result.current.onResize())
    expect(fit).toHaveBeenCalledTimes(1)
  })

  it('makes no move when the layout settles after the reader zoomed', () => {
    const { fit, result } = setUp('p1')
    act(() => result.current.onReaderMove())
    act(() => result.current.onSettled())
    expect(fit).not.toHaveBeenCalled()
  })

  it("makes no move while nothing is left free (a phone's controls opened over its details), so the reader's view survives", () => {
    const room = { current: { x: 0, y: 0, w: 400, h: 800 } }
    const { fit, wake, result, rerender } = setUp('p1', { x: 200, y: 300 }, room)
    act(() => result.current.onReaderMove())
    // the controls open: only a thin strip at the edge stays uncovered
    room.current = { x: 392, y: 0, w: 8, h: 340 }
    rerender({ roomKey: 'controls-open' })
    act(() => result.current.onSettled())
    expect(wake).toHaveBeenCalled()
    expect(fit).not.toHaveBeenCalled()
    // they fold again: the part is still in the room, so the view stays the reader's
    room.current = { x: 0, y: 0, w: 400, h: 800 }
    rerender({ roomKey: 'controls-reduced' })
    expect(fit).not.toHaveBeenCalled()
  })
})

describe('useCamera, the opening and the following', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const free = { x: 0, y: 0, w: 400, h: 800 }
  function hook(motion: boolean, selectedId: string | null, ready = () => true) {
    const fit = vi.fn()
    const graph = {
      current: { fit, toScreen: () => ({ x: 100, y: 100 }), ready } as unknown as GraphHandle,
    }
    const view = renderHook(() =>
      useCamera({
        graph,
        view: { nodes: [PART], links: [] },
        selectedId,
        focus: null,
        drill: 'd',
        roomKey: 'r',
        motion,
        wake: () => undefined,
        freeRoom: () => free,
      }),
    )
    return { fit, ...view }
  }

  it('flies the whole map in from far out over 1600 ms when it first draws', () => {
    const { fit } = hook(true, null)
    act(() => vi.advanceTimersByTime(100))
    expect(fit).toHaveBeenCalledWith(1600, free, undefined, false, true)
  })

  it('waits for the layout to be ready before the fly-in, so it is not lost', () => {
    let ready = false
    const { fit } = hook(true, null, () => ready)
    act(() => vi.advanceTimersByTime(300))
    expect(fit).not.toHaveBeenCalled()
    ready = true
    act(() => vi.advanceTimersByTime(300))
    expect(fit).toHaveBeenCalledWith(1600, free, undefined, false, true)
  })

  it('makes no fly-in with reduced motion: the map is framed at once', () => {
    const { fit } = hook(false, null)
    act(() => vi.runAllTimers())
    expect(fit).toHaveBeenCalled()
    for (const call of fit.mock.calls) {
      expect(call[0]).toBe(0)
      expect(call[4]).toBeUndefined()
    }
  })

  it('follows the selected part while the layout settles, until the reader moves the view', () => {
    const { fit, result } = hook(true, 'p1')
    act(() => vi.advanceTimersByTime(5000))
    fit.mockClear()
    act(() => vi.advanceTimersByTime(1000))
    act(() => result.current.onTick())
    expect(fit).toHaveBeenCalledTimes(1)
    expect(fit.mock.calls[0][0]).toBe(0)
    act(() => result.current.onReaderMove())
    act(() => vi.advanceTimersByTime(1000))
    act(() => result.current.onTick())
    expect(fit).toHaveBeenCalledTimes(1)
  })

  it('does not follow the whole map, which the reader has no part picked for', () => {
    const { fit, result } = hook(true, null)
    act(() => vi.advanceTimersByTime(5000))
    fit.mockClear()
    act(() => vi.advanceTimersByTime(1000))
    act(() => result.current.onTick())
    expect(fit).not.toHaveBeenCalled()
  })
})

describe('useCamera, review fixes', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const free = { x: 0, y: 0, w: 400, h: 800 }
  type Props = { selectedId: string | null; motion: boolean; drill: string }
  function hook(initial: Props, ready = () => true) {
    const fit = vi.fn()
    const panBy = vi.fn()
    const zoomBy = vi.fn()
    const stop = vi.fn()
    const graph = {
      current: {
        fit,
        panBy,
        zoomBy,
        stop,
        toScreen: () => ({ x: 100, y: 100 }),
        ready,
      } as unknown as GraphHandle,
    }
    const view = renderHook(
      (p: Props) =>
        useCamera({
          graph,
          view: { nodes: [PART], links: [] },
          selectedId: p.selectedId,
          focus: { nodes: new Set(['p1']), links: new Set<string>() },
          drill: p.drill,
          roomKey: 'r',
          motion: p.motion,
          wake: () => undefined,
          freeRoom: () => free,
        }),
      { initialProps: initial },
    )
    return { fit, panBy, zoomBy, stop, ...view }
  }

  it('counts a keyboard pan or zoom as the reader’s move, so following stops and the flight ends', () => {
    const { fit, panBy, zoomBy, stop, result } = hook({
      selectedId: 'p1',
      motion: true,
      drill: 'd',
    })
    act(() => vi.advanceTimersByTime(5000))
    fit.mockClear()
    act(() => result.current.panBy(10, 0, 0))
    act(() => result.current.zoomBy(1.3, 0))
    expect(panBy).toHaveBeenCalledWith(10, 0, 0)
    expect(zoomBy).toHaveBeenCalledWith(1.3, 0)
    expect(stop).toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1000))
    act(() => result.current.onTick())
    expect(fit).not.toHaveBeenCalled()
  })

  it('does not follow while a delayed move is still pending or flying, and follows once it is done', () => {
    const { fit, result, rerender } = hook({ selectedId: 'p1', motion: true, drill: 'd' })
    act(() => vi.advanceTimersByTime(5000))
    rerender({ selectedId: 'p1', motion: true, drill: 'e' })
    fit.mockClear()
    // the drill change is framed after its spread delay and flies for the move's time
    act(() => vi.advanceTimersByTime(300))
    act(() => result.current.onTick())
    act(() => vi.advanceTimersByTime(600))
    act(() => result.current.onTick())
    // the one call is the drill change's own move (700 ms), never a follow (0 ms)
    expect(fit.mock.calls.filter((c) => c[0] === 0)).toHaveLength(0)
    act(() => vi.advanceTimersByTime(300))
    act(() => vi.advanceTimersByTime(3000))
    fit.mockClear()
    act(() => result.current.onTick())
    // the follow (0 ms); the selection's own second framing, 1300 ms after the first, is a flight
    expect(fit.mock.calls.filter((c) => c[0] === 0)).toHaveLength(1)
  })

  it('stops following a part once it is no longer selected', () => {
    const { fit, result, rerender } = hook({ selectedId: 'p1', motion: true, drill: 'd' })
    act(() => vi.advanceTimersByTime(5000))
    rerender({ selectedId: null, motion: true, drill: 'd' })
    act(() => vi.advanceTimersByTime(3000))
    fit.mockClear()
    act(() => result.current.onTick())
    expect(fit).not.toHaveBeenCalled()
  })

  it('opens without a fly-in when reduced motion is found only after the opening was asked for', () => {
    let ready = false
    const { fit, rerender } = hook({ selectedId: null, motion: true, drill: 'd' }, () => ready)
    act(() => vi.advanceTimersByTime(200))
    rerender({ selectedId: null, motion: false, drill: 'd' })
    ready = true
    act(() => vi.advanceTimersByTime(300))
    expect(fit).toHaveBeenCalledWith(0, free)
    for (const call of fit.mock.calls) expect(call[4]).toBeUndefined()
  })
})
