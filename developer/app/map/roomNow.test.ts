import { describe, expect, it } from 'vitest'

import { clearOfFade, sideFadePx } from './roomNow'

describe('clearOfFade', () => {
  it('keeps the free room off the faded strips at a wide drawing’s sides, and leaves a room inside them alone', () => {
    expect(sideFadePx(900)).toBe(28)
    expect(clearOfFade({ x: 0, y: 10, w: 900, h: 300 }, 900)).toEqual({
      x: 28,
      y: 10,
      w: 844,
      h: 300,
    })
    expect(clearOfFade({ x: 100, y: 0, w: 200, h: 50 }, 900)).toEqual({
      x: 100,
      y: 0,
      w: 200,
      h: 50,
    })
    expect(clearOfFade({ x: 0, y: 0, w: 20, h: 50 }, 900).w).toBe(0)
  })

  it('does not fade a phone’s drawing, which meets the screen’s edges', () => {
    expect(sideFadePx(390)).toBe(0)
    expect(clearOfFade({ x: 0, y: 0, w: 390, h: 50 }, 390)).toEqual({ x: 0, y: 0, w: 390, h: 50 })
  })

  it('fades a narrow drawing between the panels of a wide page, judged by the page, not the drawing', () => {
    expect(clearOfFade({ x: 0, y: 0, w: 486, h: 50 }, 486, 1280)).toEqual({
      x: 28,
      y: 0,
      w: 430,
      h: 50,
    })
  })
})
