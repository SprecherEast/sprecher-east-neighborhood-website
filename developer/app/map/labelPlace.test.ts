import { describe, expect, it } from 'vitest'

import {
  badgeHits,
  leaderCrosses,
  leaderLength,
  leaderPlacements,
  leadersCross,
  leaderTo,
  MAX_TILT,
  obbOverlaps,
  placements,
  uprightTilt,
  type Oriented,
} from './labelPlace'

const box = (cx: number, cy: number, w: number, h: number, angle = 0): Oriented => ({
  cx,
  cy,
  w,
  h,
  angle,
})
const deg = (d: number) => (d * Math.PI) / 180

describe('uprightTilt', () => {
  it('keeps a flat name flat and a gentle tilt as it is', () => {
    expect(uprightTilt(0)).toBe(0)
    expect(uprightTilt(deg(20))).toBeCloseTo(deg(20))
    expect(uprightTilt(deg(-30))).toBeCloseTo(deg(-30))
  })

  it('flips a name that would read upside down to the side that reads upright', () => {
    expect(uprightTilt(deg(170))).toBeCloseTo(deg(-10))
    expect(uprightTilt(deg(-170))).toBeCloseTo(deg(10))
    expect(uprightTilt(deg(180))).toBeCloseTo(0)
  })

  it('never tilts a name more than 45 degrees from flat, whichever way a line runs', () => {
    expect(MAX_TILT).toBeCloseTo(deg(45))
    for (let d = -720; d <= 720; d += 7) {
      const tilt = uprightTilt(deg(d))
      expect(Math.abs(tilt), `${d}`).toBeLessThanOrEqual(MAX_TILT + 1e-9)
    }
    expect(uprightTilt(deg(80))).toBeCloseTo(deg(45))
    expect(uprightTilt(deg(-100))).toBeCloseTo(deg(45))
  })
})

describe('obbOverlaps', () => {
  it('sees flat boxes overlap or clear each other', () => {
    expect(obbOverlaps(box(0, 0, 10, 4), box(8, 0, 10, 4))).toBe(true)
    expect(obbOverlaps(box(0, 0, 10, 4), box(11, 0, 10, 4))).toBe(false)
    expect(obbOverlaps(box(0, 0, 10, 4), box(0, 5, 10, 4))).toBe(false)
  })

  it('counts a rotated box: a tilted one reaches where its flat bounds would not', () => {
    // a long box tilted 45 degrees reaches the corner a flat one of the same size would miss
    const tilted = box(0, 0, 20, 2, deg(45))
    expect(obbOverlaps(tilted, box(6.5, 6.5, 2, 2))).toBe(true)
    expect(obbOverlaps(box(0, 0, 20, 2), box(6.5, 6.5, 2, 2))).toBe(false)
    // and the flat bounds of a tilted box are wider than the box itself
    expect(obbOverlaps(tilted, box(6.5, -6.5, 2, 2))).toBe(false)
  })

  it('is symmetric', () => {
    const a = box(0, 0, 20, 4, deg(30))
    const b = box(9, 3, 12, 4, deg(-20))
    expect(obbOverlaps(a, b)).toBe(obbOverlaps(b, a))
  })
})

describe('badgeHits', () => {
  it('sees a disc touch a box, flat or tilted, and miss it', () => {
    expect(badgeHits(box(0, 0, 20, 4), { x: 0, y: 5, r: 4 })).toBe(true)
    expect(badgeHits(box(0, 0, 20, 4), { x: 0, y: 8, r: 4 })).toBe(false)
    expect(badgeHits(box(0, 0, 20, 4, deg(45)), { x: 7, y: 7, r: 2 })).toBe(true)
    expect(badgeHits(box(0, 0, 20, 4, deg(45)), { x: 7, y: -7, r: 2 })).toBe(false)
  })
})

describe('placements', () => {
  const node = { x: 100, y: 50, radius: 10 }
  const size = { w: 40, h: 8, k: 1 }

  it('puts a name flat under its node first, as by default', () => {
    const [first] = placements(node, size)
    expect(first).toEqual({ cx: 100, cy: 50 + 10 + 5 + 4, w: 40, h: 8, angle: 0 })
  })

  it('then sets it along the line from its parent, within 45 degrees of flat, upright', () => {
    const steep = placements(node, size, { x: 100, y: 0 })[1]
    expect(steep.angle).toBeCloseTo(MAX_TILT)
    const gentle = placements(node, size, {
      x: 100 - 100 * Math.cos(deg(20)),
      y: 50 - 100 * Math.sin(deg(20)),
    })[1]
    expect(gentle.angle).toBeCloseTo(deg(20))
    // away from the parent: below it when the line runs down
    expect(steep.cy).toBeGreaterThan(node.y)
  })

  it('offers flat and tilted places above and beside the node as well, none beyond 45 degrees', () => {
    const all = placements(node, size, { x: 0, y: 0 })
    expect(all.some((p) => p.angle === 0 && p.cy < node.y)).toBe(true)
    expect(all.some((p) => p.angle === 0 && p.cx > node.x + 10)).toBe(true)
    expect(all.some((p) => p.angle === 0 && p.cx < node.x - 10)).toBe(true)
    for (const p of all) expect(Math.abs(p.angle)).toBeLessThanOrEqual(MAX_TILT + 1e-9)
  })

  it('never lays a place over its own node', () => {
    for (const p of placements(node, size, { x: 0, y: 0 }))
      expect(badgeHits(p, { x: node.x, y: node.y, r: node.radius - 0.5 })).toBe(false)
  })
})

describe('the places a name that must show takes away from its node, with a leader line', () => {
  it('covers the whole free room on a grid, level, every place inside it', () => {
    const room = { x0: 0, y0: 0, x1: 100, y1: 40 }
    const spots = leaderPlacements(
      { x: 50, y: 20, radius: 5 },
      { w: 40, h: 10, k: 1 },
      { room, rings: 3 },
    )
    expect(spots.length).toBeGreaterThan(20)
    for (const s of spots) {
      expect(s.angle).toBe(0)
      expect(s.cx - s.w / 2).toBeGreaterThanOrEqual(0)
      expect(s.cx + s.w / 2).toBeLessThanOrEqual(100)
      expect(s.cy - s.h / 2).toBeGreaterThanOrEqual(0)
      expect(s.cy + s.h / 2).toBeLessThanOrEqual(40)
    }
  })

  it('with no room, tries rings a name’s height apart round the node, below first, never on the node', () => {
    const spots = leaderPlacements({ x: 0, y: 0, radius: 5 }, { w: 40, h: 10, k: 1 }, { rings: 2 })
    expect(spots).toHaveLength(24)
    expect(spots[0].cx).toBeCloseTo(0)
    expect(spots[0].cy).toBeGreaterThan(0)
    for (const s of spots) expect(badgeHits(s, { x: 0, y: 0, r: 5 })).toBe(false)
  })

  it('runs the leader from the node’s edge to the nearest point of the name, and tells when it crosses a box', () => {
    const line = leaderTo({ x: 0, y: 0, radius: 5 }, box(0, 50, 40, 10))
    expect(line).toEqual({ x0: 0, y0: 5, x1: 0, y1: 45 })
    expect(leaderCrosses(line, box(0, 25, 20, 6))).toBe(true)
    expect(leaderCrosses(line, box(40, 25, 20, 6))).toBe(false)
  })
})

describe('leader lines against each other', () => {
  it('tells two crossing lines from two apart, and measures a line', () => {
    const across = { x0: -10, y0: 0, x1: 10, y1: 0 }
    expect(leadersCross(across, { x0: 0, y0: -10, x1: 0, y1: 10 })).toBe(true)
    expect(leadersCross(across, { x0: 20, y0: -10, x1: 20, y1: 10 })).toBe(false)
    expect(leadersCross(across, { x0: -10, y0: 5, x1: 10, y1: 5 })).toBe(false)
    expect(leaderLength({ x0: 0, y0: 0, x1: 3, y1: 4 })).toBe(5)
  })
})
