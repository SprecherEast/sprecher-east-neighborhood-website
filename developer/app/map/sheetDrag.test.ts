import { describe, expect, it } from 'vitest'

import { dragHeight, isTap, settle, SETTLE_PX, TAP_SLOP_PX, towardMap } from './sheetDrag'

describe('sheetDrag', () => {
  it('measures toward the map as down for a top sheet and up for a bottom sheet', () => {
    expect(towardMap('top', 30)).toBe(30)
    expect(towardMap('bottom', 30)).toBe(-30)
  })

  it('treats a move shorter than the slop as a tap that toggles the sheet', () => {
    expect(isTap(TAP_SLOP_PX - 1)).toBe(true)
    expect(isTap(-TAP_SLOP_PX)).toBe(false)
    expect(settle('bottom', true, 2, false)).toBe('open')
    expect(settle('bottom', false, -2, false)).toBe('reduced')
  })

  it('opens a sheet pulled far enough toward the map, from either edge', () => {
    expect(settle('bottom', true, -SETTLE_PX, true)).toBe('open')
    expect(settle('top', true, SETTLE_PX, true)).toBe('open')
  })

  it('folds a sheet pushed far enough back toward its edge', () => {
    expect(settle('bottom', false, SETTLE_PX, true)).toBe('reduced')
    expect(settle('top', false, -SETTLE_PX, true)).toBe('reduced')
  })

  it('returns a sheet to how it was after a short drag', () => {
    expect(settle('bottom', true, -(SETTLE_PX - 1), true)).toBe('reduced')
    expect(settle('top', false, -(SETTLE_PX - 1), true)).toBe('open')
  })

  it('returns a sheet to how it was after a drag that came back to where it started, never toggling it', () => {
    expect(settle('bottom', false, 0, true)).toBe('open')
    expect(settle('bottom', true, 2, true)).toBe('reduced')
  })

  it('grows the sheet with the tab and never folds it under its title bar', () => {
    expect(dragHeight('bottom', 100, -50, 80)).toBe(150)
    expect(dragHeight('top', 100, 50, 80)).toBe(150)
    expect(dragHeight('bottom', 100, 60, 80)).toBe(80)
  })
})
