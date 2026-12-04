// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { installMapEnvironment, show } from './systemMap.testkit'

installMapEnvironment()

describe('the map’s surface', () => {
  it('follows the site’s light or dark mode instead of forcing its own', () => {
    const { container } = show()
    const root = container.querySelector('.map-root') as HTMLElement
    expect(root.hasAttribute('data-theme')).toBe(false)
    expect(root.className).not.toMatch(/color-scheme:dark/)
  })

  it('centres the glow on the drawing between the panels and the sheets, not on the whole page', () => {
    const { container } = show()
    const backdrop = container.querySelector('[data-map-backdrop]') as HTMLElement
    for (const axis of ['--glow-x', '--glow-y'])
      expect(backdrop.style.getPropertyValue(axis), axis).toMatch(
        /^calc\(\d+px \+ \(100% - \d+px\) \* 0\.\d+\)$/,
      )
  })

  it('puts the glow at 65% across and 35% down the drawing', () => {
    const { container } = show()
    const backdrop = container.querySelector('[data-map-backdrop]') as HTMLElement
    expect(backdrop.style.getPropertyValue('--glow-x')).toContain('* 0.65')
    expect(backdrop.style.getPropertyValue('--glow-y')).toContain('* 0.35')
  })

  it('keeps the legend bar 16 px above the footer, headed by a 10 px uppercase "Legend", and the overview 16 px in', () => {
    const { container } = show()
    const bar = container.querySelector('aside[aria-label="Legend"]') as HTMLElement
    expect(bar.className).toContain('bottom-12')
    const heading = bar.querySelector('span') as HTMLElement
    expect(heading.textContent).toBe('Legend')
    expect(heading.className).toContain('text-[10px]')
    expect(heading.className).toContain('uppercase')
    const overview = container.querySelector('canvas[aria-label^="Overview"]')?.parentElement
    expect(overview?.className).toContain('right-4')
    expect(overview?.className).toContain('bottom-4')
  })
})
