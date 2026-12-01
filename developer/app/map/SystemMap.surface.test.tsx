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
        /^calc\(\d+px \+ \(100% - \d+px\) \/ 2\)$/,
      )
  })
})
