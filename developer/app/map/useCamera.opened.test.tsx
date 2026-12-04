// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GraphHandle } from './graphTypes'
import { useCamera } from './useCamera'
import type { View, ViewNode } from './view'

const node = (id: string, level: ViewNode['level'], extra: Partial<ViewNode> = {}) =>
  ({
    id,
    level,
    cluster: 'k',
    module: 'site',
    part: level === 'part' ? 1 : -1,
    x: 0,
    y: 0,
    radius: 5,
    ...extra,
  }) as ViewNode

const free = { x: 0, y: 0, w: 400, h: 800 }
const closed: View = {
  nodes: [node('root', 'root'), node('m:site', 'module'), node('c:k', 'cluster')],
  links: [],
}
const opened: View = { nodes: [...closed.nodes, node('p1', 'part'), node('p2', 'part')], links: [] }

function setUp(screen: (x: number, y: number) => { x: number; y: number }, ready = true) {
  const fit = vi.fn()
  const fitOpened = vi.fn()
  const graph = {
    current: { fit, fitOpened, toScreen: screen, ready: () => ready } as unknown as GraphHandle,
  }
  const view = renderHook(
    ({ v, drill }: { v: View; drill: string }) =>
      useCamera({
        graph,
        view: v,
        selectedId: null,
        focus: null,
        drill,
        roomKey: 'r',
        motion: true,
        wake: () => undefined,
        freeRoom: () => free,
      }),
    { initialProps: { v: closed, drill: 'a' } },
  )
  act(() => vi.advanceTimersByTime(5000))
  fit.mockClear()
  return { fit, fitOpened, ...view }
}

describe('opening a group with nothing selected in it', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('waits 650 ms, then fits the group and its children over 800 ms when a child is within 30 px of the edge', () => {
    const { fitOpened, rerender } = setUp(() => ({ x: 200, y: 700 }))
    // every point is 100 px from the bottom edge (800): on screen, so nothing is cut
    rerender({ v: opened, drill: 'b' })
    act(() => vi.advanceTimersByTime(700))
    expect(fitOpened).not.toHaveBeenCalled()
    const edge = setUp(() => ({ x: 200, y: 790 }))
    edge.rerender({ v: opened, drill: 'b' })
    act(() => vi.advanceTimersByTime(649))
    expect(edge.fitOpened).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(2))
    expect(edge.fitOpened).toHaveBeenCalledTimes(1)
    const [ids, room, ms] = edge.fitOpened.mock.calls[0]
    expect([...ids].sort()).toEqual(['c:k', 'p1', 'p2'])
    expect(room).toEqual(free)
    expect(ms).toBe(800)
  })

  it('does not fit again for the same opening when the layout comes to rest', () => {
    const { fit, result } = setUp(() => ({ x: 200, y: 300 }))
    act(() => result.current.onSettled())
    expect(fit).not.toHaveBeenCalled()
  })

  it('looks only at the newly shown children: the group near the edge does not count', () => {
    const view: View = {
      nodes: [...closed.nodes, node('p1', 'part', { x: 100 }), node('p2', 'part', { x: 100 })],
      links: [],
    }
    // the group (at x 0) is 5 px from the edge, its children (at x 100) well inside
    const { fitOpened, rerender } = setUp((x) => (x === 0 ? { x: 5, y: 5 } : { x: 200, y: 400 }))
    rerender({ v: view, drill: 'b' })
    act(() => vi.advanceTimersByTime(800))
    expect(fitOpened).not.toHaveBeenCalled()
  })

  it('still flies the opening in when the graph arrives late, after a slow load, and under strict mode', () => {
    const fit = vi.fn()
    const handle = {
      fit,
      toScreen: () => ({ x: 1, y: 1 }),
      ready: () => true,
    } as unknown as GraphHandle
    const graph: { current: GraphHandle | null } = { current: null }
    renderHook(
      () =>
        useCamera({
          graph,
          view: closed,
          selectedId: null,
          focus: null,
          drill: 'a',
          roomKey: 'r',
          motion: true,
          wake: () => undefined,
          freeRoom: () => free,
        }),
      { wrapper: React.StrictMode },
    )
    // ten seconds with no graph yet: the opening keeps waiting for it
    act(() => vi.advanceTimersByTime(10_000))
    expect(fit).not.toHaveBeenCalled()
    graph.current = handle
    act(() => vi.advanceTimersByTime(200))
    expect(fit).toHaveBeenCalledTimes(1)
    expect(fit).toHaveBeenCalledWith(1600, free, undefined, false, true)
  })

  const setup = (strict: boolean) => {
    const fit = vi.fn()
    const handle = {
      fit,
      toScreen: () => ({ x: 1, y: 1 }),
      ready: () => true,
    } as unknown as GraphHandle
    const graph: { current: GraphHandle | null } = { current: null }
    const hook = renderHook(
      () =>
        useCamera({
          graph,
          view: closed,
          selectedId: null,
          focus: null,
          drill: 'a',
          roomKey: 'r',
          motion: true,
          wake: () => undefined,
          freeRoom: () => free,
        }),
      strict ? { wrapper: React.StrictMode } : undefined,
    )
    return { fit, handle, graph, hook }
  }

  it('gives up once after 31 s with no graph: one chain only, nothing left waiting, no fit later', () => {
    const { fit, handle, graph } = setup(true)
    act(() => vi.advanceTimersByTime(31_000))
    expect(vi.getTimerCount()).toBe(0)
    graph.current = handle
    act(() => vi.advanceTimersByTime(5_000))
    expect(fit).not.toHaveBeenCalled()
  })

  it('makes no call when the map goes away while the opening is waiting', () => {
    const { fit, handle, graph, hook } = setup(false)
    act(() => vi.advanceTimersByTime(2_000))
    hook.unmount()
    graph.current = handle
    act(() => vi.advanceTimersByTime(40_000))
    expect(fit).not.toHaveBeenCalled()
  })

  it('does not start a second opening while one is waiting', () => {
    const { fit, handle, graph, hook } = setup(false)
    act(() => vi.advanceTimersByTime(1_000))
    hook.rerender()
    graph.current = handle
    act(() => vi.advanceTimersByTime(500))
    expect(fit).toHaveBeenCalledTimes(1)
  })
})
