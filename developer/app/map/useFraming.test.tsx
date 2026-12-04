// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useFraming } from './useFraming'

/** A phone's map with its controls sheet at the top, open. */
function phoneMap() {
  const root = document.createElement('div')
  const sheet = document.createElement('section')
  sheet.setAttribute('aria-label', 'Map controls')
  sheet.dataset.sheet = 'top'
  sheet.dataset.reduced = 'false'
  root.append(sheet)
  document.body.append(root)
  return { root, sheet }
}

describe('useFraming on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('names a new room when the controls sheet folds, though the drawing keeps its size', async () => {
    const { root, sheet } = phoneMap()
    const ref = { current: root }
    const { result } = renderHook(() =>
      useFraming({
        desktop: false,
        wide: false,
        leftOpen: true,
        detailsOpen: true,
        selected: 'p1',
        rootWidth: 390,
        root: ref,
      }),
    )
    const before = result.current
    await act(async () => {
      sheet.dataset.reduced = 'true'
      await Promise.resolve()
    })
    expect(result.current.roomKey).not.toBe(before.roomKey)
    // the folded sheet's height is measured by its observer, not at once: the drawing is not resized by the fold
    expect(result.current.insets.top).toBe(before.insets.top)
  })
})

describe('useFraming on a wide screen', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('gives the drawing the room the details leave when they are reduced to their title bar', async () => {
    const root = document.createElement('div')
    const details = document.createElement('section')
    details.setAttribute('aria-label', 'Details')
    details.dataset.reduced = 'false'
    root.append(details)
    document.body.append(root)
    const { result } = renderHook(() =>
      useFraming({
        desktop: true,
        wide: true,
        leftOpen: true,
        detailsOpen: true,
        selected: 'p1',
        rootWidth: 1440,
        root: { current: root },
      }),
    )
    const open = result.current.insets.right
    expect(open).toBeGreaterThan(0)
    await act(async () => {
      details.dataset.reduced = 'true'
      await Promise.resolve()
    })
    expect(result.current.insets.right).toBe(0)
  })
})

describe('the legend bar', () => {
  const dock = (rootWidth: number) =>
    renderHook(() =>
      useFraming({
        desktop: true,
        wide: true,
        leftOpen: true,
        detailsOpen: false,
        selected: null,
        rootWidth,
        root: { current: document.createElement('div') },
      }),
    ).result.current

  it('docks along the bottom on a page 1100 px wide or more, and is hidden below that', () => {
    expect(dock(1100).docked).toBe(true)
    expect(dock(1099).docked).toBe(false)
  })
})
