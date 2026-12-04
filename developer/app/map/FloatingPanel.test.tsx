// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FloatingPanel } from './FloatingPanel.client'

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
})
