import { describe, expect, it } from 'vitest'

import { clampFrame, MAX_PANEL_WIDTH, MIN_PANEL_WIDTH, reservedSides } from './panelFrame'
import { stretchFor } from './layoutPlan'

const box = { width: 1000, height: 700 }

describe('clampFrame', () => {
  it('leaves a frame that fits as it is', () => {
    expect(clampFrame({ x: 20, y: 30, width: 320 }, box)).toEqual({ x: 20, y: 30, width: 320 })
  })
  it('keeps the width within its limits', () => {
    expect(clampFrame({ x: 0, y: 0, width: 50 }, box).width).toBe(MIN_PANEL_WIDTH)
    expect(clampFrame({ x: 0, y: 0, width: 5000 }, box).width).toBe(MAX_PANEL_WIDTH)
    expect(clampFrame({ x: 0, y: 0, width: 600 }, { width: 400, height: 400 }).width).toBe(400)
  })
  it('never loses the panel off the screen: part of it always stays to grab', () => {
    const far = clampFrame({ x: 5000, y: 5000, width: 300 }, box)
    expect(far.x).toBeLessThan(box.width)
    expect(far.y).toBeLessThan(box.height)
    const gone = clampFrame({ x: -5000, y: -50, width: 300 }, box)
    expect(gone.x + gone.width).toBeGreaterThan(0)
    expect(gone.y).toBe(0)
  })
})

describe('reservedSides', () => {
  it('keeps both panels’ room when enough map is left between them', () => {
    expect(reservedSides(1440, 368, 416)).toEqual({ left: 368, right: 416 })
  })

  it('gives up the details side first, then the controls side, so some map is always framed', () => {
    expect(reservedSides(900, 368, 416)).toEqual({ left: 368, right: 0 })
    expect(reservedSides(500, 368, 416)).toEqual({ left: 0, right: 0 })
  })
})

describe('stretchFor', () => {
  it('shapes the layout to the free area: taller on a tall one, wider on a wide one, within limits', () => {
    expect(stretchFor(390, 700)).toBeGreaterThan(1.5)
    expect(stretchFor(1100, 560)).toBeLessThan(1)
    expect(stretchFor(4000, 200)).toBe(0.6)
    expect(stretchFor(0, 500)).toBe(1)
  })
})
