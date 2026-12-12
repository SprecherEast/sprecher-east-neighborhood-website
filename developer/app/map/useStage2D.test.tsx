// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useStage2D } from './useStage2D'

describe('useStage2D flyIn', () => {
  const fake = () => {
    const g = { centerAt: vi.fn(() => ({ x: 0, y: 0 })), zoom: vi.fn() }
    return { g, ref: { current: g as never } }
  }

  it('applies the fitted view at once when motion is off, with no flight', () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    const { g, ref } = fake()
    const { result } = renderHook(() => useStage2D(ref, () => [], false, 0.06))
    result.current.flyIn({ k: 1.2, x: 5, y: 6 })
    expect(g.centerAt).toHaveBeenCalledWith(5, 6, 0)
    expect(g.zoom).toHaveBeenCalledWith(1.2, 0)
    expect(raf).not.toHaveBeenCalled()
    raf.mockRestore()
  })

  it('flies in with motion on', () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
    const { g, ref } = fake()
    const { result } = renderHook(() => useStage2D(ref, () => [], true, 0.06))
    result.current.flyIn({ k: 1.2, x: 5, y: 6 })
    expect(raf).toHaveBeenCalled()
    expect(g.zoom).toHaveBeenCalledWith(expect.closeTo(0.42), 0)
    raf.mockRestore()
  })
})

describe('useStage2D settling', () => {
  const ref = { current: undefined }
  const placed = { id: 'a', level: 'root', x: 1, y: 2 } as never

  it('is not ready, and draws nothing, until the layout has settled', () => {
    const { result } = renderHook(() => useStage2D(ref, () => [placed], false, 0.06))
    result.current.frame([placed], 0)
    expect(result.current.settled()).toBe(false)
    expect(result.current.opened()).toBe(false)
  })

  it('is ready once the layout has settled and there are places to draw, with or without motion', () => {
    for (const motion of [true, false]) {
      const { result } = renderHook(() => useStage2D(ref, () => [placed], motion, 0.06))
      result.current.markSettled()
      expect(result.current.settled()).toBe(true)
      expect(result.current.opened()).toBe(true)
    }
  })
})
