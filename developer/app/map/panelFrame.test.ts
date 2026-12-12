import { describe, expect, it } from 'vitest'

import {
  clampFrame,
  CONTROLS_REACH,
  CONTROLS_WIDTH,
  DETAILS_WIDTH,
  PANEL_GAP,
  LEGEND_MIN_PAGE_WIDTH,
  controlsReach,
  MAX_PANEL_WIDTH,
  MIN_PANEL_WIDTH,
  reservedSides,
} from './panelFrame'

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

describe('the page chrome, to the agreed spec', () => {
  it('keeps panels 16 px in from the edges, the left column 330 wide and the details panel 400', () => {
    expect(PANEL_GAP).toBe(16)
    expect(CONTROLS_WIDTH).toBe(330)
    expect(DETAILS_WIDTH).toBe(400)
  })

  it('hides the legend bar below a page 1100 px wide', () => {
    expect(LEGEND_MIN_PAGE_WIDTH).toBe(1100)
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

describe('controlsReach', () => {
  const base = { desktop: true, open: true, reduced: false }

  it('keeps the controls’ side of the map whenever the panel stands open beside it, folded for the details or not', () => {
    // a reader who opens the panel again while the details show gets the side back, so nothing slides under it
    expect(controlsReach(base)).toBe(CONTROLS_REACH)
  })

  it('gives the side back to the map when the panel is closed or reduced to its title bar, or on a phone', () => {
    expect(controlsReach({ ...base, open: false })).toBe(0)
    // reduced, it floats over the top like a bar, which the camera already keeps clear of
    expect(controlsReach({ ...base, reduced: true })).toBe(0)
    expect(controlsReach({ ...base, desktop: false })).toBe(0)
  })
})
