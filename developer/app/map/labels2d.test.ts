import { describe, expect, it } from 'vitest'

import { groupSpots } from './labels2d'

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
