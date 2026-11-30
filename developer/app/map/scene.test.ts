import { describe, expect, it } from 'vitest'

import { screenRadius } from './scene'

describe('screenRadius', () => {
  it('follows the zoom up to full size, so nodes never crowd closer than the layout placed them', () => {
    expect(screenRadius(20, 1)).toBe(20)
    expect(screenRadius(20, 0.5)).toBe(10)
  })

  it('grows more slowly than the spacing when zoomed in, so close up there is room between nodes', () => {
    expect(screenRadius(20, 2)).toBeGreaterThan(20)
    expect(screenRadius(20, 2)).toBeLessThan(40)
  })

  it('never shrinks past what can still be seen and tapped', () => {
    expect(screenRadius(8, 0.05)).toBe(3)
  })
})
