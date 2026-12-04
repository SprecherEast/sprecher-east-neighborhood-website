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
    expect(g.zoom).toHaveBeenCalledWith(expect.closeTo(0.24), 0)
    raf.mockRestore()
  })
})
