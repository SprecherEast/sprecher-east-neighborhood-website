import { describe, expect, it } from 'vitest'

import { DOTS_PER_LINE, dotsAt, pulseAt, PULSE_PERIOD_MS, ringDashOffset } from './focusMotion'

describe('ringDashOffset', () => {
  it('turns with time, and slower on screen the closer the zoom', () => {
    expect(ringDashOffset(2000, 1, true)).toBeLessThan(ringDashOffset(1000, 1, true))
    expect(Math.abs(ringDashOffset(1000, 2, true))).toBeLessThan(
      Math.abs(ringDashOffset(1000, 1, true)),
    )
  })
  it('stands still with reduced motion', () => {
    expect(ringDashOffset(5000, 1, false)).toBe(0)
    expect(ringDashOffset(9000, 1, false)).toBe(0)
  })
})

describe('pulseAt', () => {
  it('breathes between 0 and 1', () => {
    const values = [0, 0.25, 0.5, 0.75].map((f) => pulseAt(f * PULSE_PERIOD_MS, true))
    expect(Math.max(...values)).toBeCloseTo(1)
    expect(Math.min(...values)).toBeCloseTo(0)
  })
  it('holds still with reduced motion', () => {
    expect(pulseAt(0, false)).toBe(pulseAt(1234, false))
  })
})

describe('dotsAt', () => {
  it('spreads a few dots along the line, each fading in and out at the ends', () => {
    const dots = dotsAt(1000, true)
    expect(dots).toHaveLength(DOTS_PER_LINE)
    for (const dot of dots) {
      expect(dot.t).toBeGreaterThanOrEqual(0)
      expect(dot.t).toBeLessThan(1)
    }
    expect(dotsAt(0, true)[0].alpha).toBe(0)
    expect(Math.max(...dots.map((d) => d.alpha))).toBeGreaterThan(0.9)
  })
  it('shows none with reduced motion', () => {
    expect(dotsAt(1000, false)).toEqual([])
  })
})
