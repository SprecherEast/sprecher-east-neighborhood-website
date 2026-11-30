import { describe, expect, it } from 'vitest'

import { groupSpots, radialLabel } from './labels2d'

describe('groupSpots', () => {
  const group = { key: 'g', cluster: 'k', text: 'Rules', size: 8, x: 100, y: 50, reach: 30 }

  it('offers only places clear of the group, above, below and beside it, never across its dots', () => {
    const spots = groupSpots(group, 60, 12, 4)
    expect(spots.length).toBeGreaterThanOrEqual(4)
    for (const s of spots) {
      // the nearest point of the name's box to the group's middle lies outside the group's reach
      const nx = Math.max(s.x, Math.min(group.x, s.x + s.w))
      const ny = Math.max(s.y, Math.min(group.y, s.y + s.h))
      expect(Math.hypot(nx - group.x, ny - group.y)).toBeGreaterThanOrEqual(group.reach)
    }
    const sides = spots.map((s) => Math.sign(Math.round(s.x + s.w / 2 - group.x)))
    expect(sides).toContain(1)
    expect(sides).toContain(-1)
  })
})

describe('radialLabel', () => {
  it('sets a name on the right half outward along its spoke, reading left to right from just outside its node', () => {
    const at = radialLabel({ x: 100, y: 0, radius: 6 }, 3)
    expect(at.angle).toBeCloseTo(0)
    expect(at.align).toBe('left')
    expect(at.x).toBeCloseTo(109)
    expect(at.y).toBeCloseTo(0)
  })

  it('turns a name on the left half the other way up, so it never reads upside down', () => {
    const at = radialLabel({ x: -100, y: 0, radius: 6 }, 3)
    expect(Math.abs(at.angle)).toBeLessThan(Math.PI / 2 + 1e-9)
    expect(at.align).toBe('right')
    expect(at.x).toBeCloseTo(-109)
  })

  it('keeps a name above or below the middle on its spoke', () => {
    const at = radialLabel({ x: 0, y: -100, radius: 6 }, 3)
    expect(Math.hypot(at.x, at.y)).toBeCloseTo(109)
    expect(Math.abs(at.angle)).toBeLessThanOrEqual(Math.PI / 2 + 1e-9)
  })
})
