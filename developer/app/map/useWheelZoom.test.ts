import { describe, expect, it } from 'vitest'

import { JUST_OPENED_MS } from './useNodePicks'
import { DOUBLE_CLICK_MS } from './clickTracker'
import { WHEEL_ZOOM, wheelFactor } from './useWheelZoom'

describe('the wheel and the clicks, as the agreed spec has them', () => {
  it('zooms by exp(-deltaY * 0.0014) between 0.06 and 5', () => {
    expect(wheelFactor(0)).toBe(1)
    expect(wheelFactor(100)).toBeCloseTo(Math.exp(-0.14))
    expect(wheelFactor(-100)).toBeCloseTo(Math.exp(0.14))
    expect([WHEEL_ZOOM.min, WHEEL_ZOOM.max]).toEqual([0.06, 5])
  })

  it('makes a double-click of two clicks within 330 ms, and ignores one within 600 ms of opening a group', () => {
    expect(DOUBLE_CLICK_MS).toBe(330)
    expect(JUST_OPENED_MS).toBe(600)
  })
})
