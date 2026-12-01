// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FloatingPanel } from './FloatingPanel.client'

beforeEach(() =>
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })),
)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function panel(foldKey: string, foldOnLeaveKey: string) {
  return (
    <div>
      <FloatingPanel
        title="Map controls"
        label="Map controls"
        initial={{ x: 12, y: 12, width: 344 }}
        resizeFrom="right"
        sheet="top"
        onClose={() => undefined}
        container={{ current: null }}
        foldable
        foldKey={foldKey}
        foldOnLeaveKey={foldOnLeaveKey}
      >
        <button type="button">Database tables</button>
        <button type="button">Busy tables only</button>
      </FloatingPanel>
      <button type="button">On the map</button>
    </div>
  )
}

const expanded = () =>
  screen.getByRole('button', { name: /(Reduce|Expand) Map controls/ }).getAttribute('aria-expanded')

describe('folding the controls', () => {
  it('keeps the panel open, focus on the switch, while the reader is still in it, and folds once they leave', async () => {
    const { rerender } = render(panel('a', 'off'))
    const tables = screen.getByRole('button', { name: 'Database tables' })
    tables.focus()
    rerender(panel('a', 'tables'))
    await act(async () => undefined)
    expect(expanded()).toBe('true')
    expect(document.activeElement).toBe(tables)
    // the next control under it is still there for the next key
    expect(screen.getByRole('button', { name: 'Busy tables only' })).toBeTruthy()
    // leaving the panel (focus moves to the map) folds it
    const map = screen.getByRole('button', { name: 'On the map' })
    fireEvent.focusOut(tables, { relatedTarget: map })
    map.focus()
    await act(async () => undefined)
    expect(expanded()).toBe('false')
  })

  it('folds once the reader touches or clicks outside the panel', async () => {
    const { rerender } = render(panel('a', 'off'))
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Database tables' }))
    rerender(panel('a', 'tables'))
    await act(async () => undefined)
    expect(expanded()).toBe('true')
    fireEvent.pointerDown(screen.getByRole('button', { name: 'On the map' }))
    await act(async () => undefined)
    expect(expanded()).toBe('false')
  })

  it('folds at once on a pick or Expand all, moving the focus to its expand button so it is never lost', async () => {
    const { rerender } = render(panel('a', 'off'))
    screen.getByRole('button', { name: 'Database tables' }).focus()
    rerender(panel('b', 'off'))
    await act(async () => new Promise((r) => setTimeout(r, 10)))
    expect(expanded()).toBe('false')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Expand Map controls' }))
  })
})
