// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FloatingPanel } from './FloatingPanel.client'

/** jsdom has no ResizeObserver: one that only reports at once is enough for the tab to place itself. */
class StubObserver {
  observe() {}
  disconnect() {}
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function show(floating: boolean, sheet: 'top' | 'bottom' = 'bottom') {
  vi.stubGlobal('matchMedia', () => ({
    matches: floating,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
  render(
    <FloatingPanel
      title="Details"
      label="Details"
      initial={{ x: 600, y: 12, width: 380 }}
      resizeFrom="left"
      sheet={sheet}
      onClose={() => undefined}
      container={{ current: null }}
    >
      <ul>
        <li>First row</li>
      </ul>
    </FloatingPanel>,
  )
  return screen.getByRole('region', { name: 'Details' })
}

describe('FloatingPanel', () => {
  it('keeps a strip of its own for the finger-sized resize grip, so the grip never covers a row', () => {
    const panel = show(true)
    const grip = screen.getByRole('separator', { name: 'Resize Details' })
    const strip = panel.querySelector('[data-grip-strip]')
    expect(strip?.className).toMatch(/pointer-coarse:block/)
    expect(strip?.className).toMatch(/pointer-coarse:h-11/)
    expect(grip.className).toMatch(/pointer-coarse:size-11/)
  })

  it('comes to the front while it is in use, so its search list is never under the other sheet', () => {
    expect(show(false).className).toMatch(/focus-within:z-40/)
  })

  /** Which way the expand or reduce chevron points, read from the icon the button shows. */
  const chevron = (name: RegExp) =>
    screen.getByRole('button', { name }).querySelector('svg')?.getAttribute('class')

  it('points a bottom sheet’s chevron up to expand it and down to reduce it, as bottom sheets do', () => {
    show(false, 'bottom')
    expect(chevron(/^Reduce Details$/)).toMatch(/chevron-down/)
    fireEvent.click(screen.getByRole('button', { name: 'Reduce Details' }))
    expect(chevron(/^Expand Details$/)).toMatch(/chevron-up/)
  })

  it('keeps a top sheet’s and a floating panel’s chevron pointing down to expand and up to reduce', () => {
    for (const floating of [false, true]) {
      show(floating, 'top')
      expect(chevron(/^Reduce Details$/)).toMatch(/chevron-up/)
      fireEvent.click(screen.getByRole('button', { name: 'Reduce Details' }))
      expect(chevron(/^Expand Details$/)).toMatch(/chevron-down/)
      cleanup()
    }
  })

  it('keeps a floating panel’s chevron pointing down to expand, wherever its sheet would sit on a phone', () => {
    show(true, 'bottom')
    fireEvent.click(screen.getByRole('button', { name: 'Reduce Details' }))
    expect(chevron(/^Expand Details$/)).toMatch(/chevron-down/)
  })

  describe('the drawer tab of a phone sheet', () => {
    const tabOf = (panel: HTMLElement) =>
      panel.parentElement?.querySelector<HTMLElement>('[data-sheet-tab]') ?? null

    const drag = (tab: HTMLElement, from: number, to: number) => {
      fireEvent.pointerDown(tab, { button: 0, clientY: from, pointerId: 1 })
      fireEvent.pointerMove(tab, { clientY: to, pointerId: 1 })
      fireEvent.pointerUp(tab, { clientY: to, pointerId: 1 })
    }

    it('sits on the edge facing the map, hidden from assistive technology, which keeps the chevron', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      for (const sheet of ['top', 'bottom'] as const) {
        const tab = tabOf(show(false, sheet))
        expect(tab?.dataset.sheetTab).toBe(sheet)
        expect(tab?.getAttribute('aria-hidden')).toBe('true')
        expect(tab?.querySelectorAll('span')).toHaveLength(3)
        cleanup()
      }
    })

    it('is not there on a floating panel, which moves by its title bar', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      expect(tabOf(show(true))).toBeNull()
    })

    it('toggles the sheet when tapped, as the chevron does', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      const panel = show(false, 'bottom')
      const tab = tabOf(panel) as HTMLElement
      drag(tab, 300, 302)
      expect(panel.dataset.reduced).toBe('true')
      drag(tab, 300, 300)
      expect(panel.dataset.reduced).toBe('false')
    })

    it('folds a bottom sheet pushed down and opens it pulled up', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      const panel = show(false, 'bottom')
      const tab = tabOf(panel) as HTMLElement
      drag(tab, 300, 360)
      expect(panel.dataset.reduced).toBe('true')
      drag(tab, 300, 240)
      expect(panel.dataset.reduced).toBe('false')
      expect(panel.style.height).toBe('')
    })

    it('opens a top sheet pulled down', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      const panel = show(false, 'top')
      const tab = tabOf(panel) as HTMLElement
      drag(tab, 100, 40)
      expect(panel.dataset.reduced).toBe('true')
      drag(tab, 100, 160)
      expect(panel.dataset.reduced).toBe('false')
    })

    it('leaves the sheet as it was after a drag that comes back to where it started', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      const panel = show(false, 'bottom')
      const tab = tabOf(panel) as HTMLElement
      fireEvent.pointerDown(tab, { button: 0, clientY: 300, pointerId: 1 })
      fireEvent.pointerMove(tab, { clientY: 360, pointerId: 1 })
      fireEvent.pointerMove(tab, { clientY: 301, pointerId: 1 })
      fireEvent.pointerUp(tab, { clientY: 301, pointerId: 1 })
      expect(panel.dataset.reduced).toBe('false')
    })

    it('follows one pointer only, and ignores a second finger and the other mouse buttons', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      const panel = show(false, 'bottom')
      const tab = tabOf(panel) as HTMLElement
      fireEvent.pointerDown(tab, { button: 2, clientY: 300, pointerId: 1, pointerType: 'mouse' })
      fireEvent.pointerUp(tab, { button: 2, clientY: 300, pointerId: 1, pointerType: 'mouse' })
      expect(panel.dataset.reduced).toBe('false')
      fireEvent.pointerDown(tab, { button: 0, clientY: 300, pointerId: 1, pointerType: 'touch' })
      fireEvent.pointerDown(tab, { button: 0, clientY: 100, pointerId: 2, pointerType: 'touch' })
      fireEvent.pointerUp(tab, { clientY: 400, pointerId: 2, pointerType: 'touch' })
      expect(panel.dataset.reduced).toBe('false')
      fireEvent.pointerMove(tab, { clientY: 360, pointerId: 1, pointerType: 'touch' })
      fireEvent.pointerUp(tab, { clientY: 360, pointerId: 1, pointerType: 'touch' })
      expect(panel.dataset.reduced).toBe('true')
    })

    it('puts the sheet back as it was when the browser takes the pointer', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      const panel = show(false, 'bottom')
      const tab = tabOf(panel) as HTMLElement
      fireEvent.pointerDown(tab, { button: 0, clientY: 300, pointerId: 1 })
      fireEvent.pointerMove(tab, { clientY: 360, pointerId: 1 })
      fireEvent.pointerCancel(tab, { pointerId: 1 })
      expect(panel.dataset.reduced).toBe('false')
      expect(panel.style.height).toBe('')
    })

    it('puts the sheet back as it was when the pointer is lost, such as a release outside the window', () => {
      vi.stubGlobal('ResizeObserver', StubObserver)
      const panel = show(false, 'bottom')
      const tab = tabOf(panel) as HTMLElement
      fireEvent.pointerDown(tab, { button: 0, clientY: 300, pointerId: 1 })
      fireEvent.pointerMove(tab, { clientY: 360, pointerId: 1 })
      fireEvent.lostPointerCapture(tab, { pointerId: 1 })
      expect(panel.dataset.reduced).toBe('false')
      expect(panel.style.height).toBe('')
    })
  })
})
