// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sideFadeStyle } from './roomNow'
import { useDrawingSize } from './useDrawingSize'

/** The map's page with the drawing in it, each sized by hand (jsdom lays nothing out). */
function mapPage(page: number, drawing: number) {
  const root = document.createElement('div')
  root.className = 'map-root'
  const box = document.createElement('div')
  root.append(box)
  document.body.append(root)
  const size = { page, drawing }
  Object.defineProperty(root, 'clientWidth', { get: () => size.page })
  box.getBoundingClientRect = () => ({ width: size.drawing, height: 300 }) as DOMRect
  return { root, box, size }
}

describe('useDrawingSize', () => {
  const watched: Element[] = []
  let notify = () => {}
  beforeEach(() => {
    watched.length = 0
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback
        }
        observe(el: Element) {
          watched.push(el)
        }
        disconnect() {}
      },
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('measures the drawing and its page at once, so the first render already has the side fade', () => {
    const { box, root } = mapPage(1280, 300)
    const { result } = renderHook(() => useDrawingSize({ current: box }))
    expect(result.current).toEqual({ width: 300, height: 300, page: 1280 })
    expect(new Set(watched)).toEqual(new Set([box, root]))
    // a narrow drawing on a wide page fades at its sides: judged by the page, not the drawing
    expect(sideFadeStyle(result.current.page)).toEqual({ '--map-side-fade': '28px' })
  })

  it('follows the page when it changes width while the drawing keeps its own', () => {
    const { box, size } = mapPage(1280, 300)
    const { result } = renderHook(() => useDrawingSize({ current: box }))
    size.page = 390
    act(() => notify())
    expect(result.current.page).toBe(390)
    expect(sideFadeStyle(result.current.page)).toEqual({ '--map-side-fade': '0px' })
  })

  it('keeps the same state when nothing changed, so nothing renders again', () => {
    const { box } = mapPage(1280, 300)
    const { result } = renderHook(() => useDrawingSize({ current: box }))
    const before = result.current
    act(() => notify())
    expect(result.current).toBe(before)
  })
})
