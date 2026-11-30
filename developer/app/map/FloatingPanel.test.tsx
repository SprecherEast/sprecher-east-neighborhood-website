// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FloatingPanel } from './FloatingPanel.client'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function show(floating: boolean) {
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
      sheet="bottom"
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
})
