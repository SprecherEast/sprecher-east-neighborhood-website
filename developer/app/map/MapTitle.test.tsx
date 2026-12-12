// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { MapTitle } from './MapTitle'

afterEach(cleanup)

describe('MapTitle', () => {
  it('reads "Sprecher East" with "Knowledge Map" under it, as plain words to a screen reader', () => {
    render(
      <h2>
        <MapTitle />
      </h2>,
    )
    expect(screen.getByRole('heading', { name: 'Sprecher East Knowledge Map' })).toBeTruthy()
  })

  it('spreads the smaller line letter by letter to the width of the name above it', () => {
    const { container } = render(<MapTitle />)
    const block = container.firstElementChild as HTMLElement
    // the block is as wide as its widest line, the name; the letters of the line below share that width
    expect(block.className).toMatch(/inline-flex/)
    expect(block.className).toMatch(/flex-col/)
    const line = block.children[1] as HTMLElement
    expect(line.className).toMatch(/justify-between/)
    expect(line.className).toMatch(/tracking-normal/)
    const letters = [...line.children].filter((c) => c.getAttribute('aria-hidden') === 'true')
    expect(letters.map((l) => l.textContent).join('')).toBe('Knowledge Map')
  })
})
