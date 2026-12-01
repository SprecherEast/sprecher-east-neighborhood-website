import { describe, expect, it } from 'vitest'

import { clearOfLines } from './labelGeometry'
import { labelSpots } from './labelPlan'

describe('labelSpots', () => {
  it('tries below, above, right and left, then the four corners beside the node, then further out with a leader line', () => {
    const spots = labelSpots(0, 0, 10, 20, 6, 2)
    const sides = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    // [below or above, right or left]: below right, below left, above right, above left
    const corners = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]
    expect(spots.map((s) => [Math.sign(s.y + s.h / 2), Math.sign(s.x + s.w / 2)])).toEqual([
      ...sides,
      ...corners,
      ...sides,
      ...sides,
    ])
    expect(spots.slice(0, 8).every((s) => !s.leader)).toBe(true)
    expect(spots.slice(8).every((s) => s.leader)).toBe(true)
  })

  it('tries first the side facing away from the node’s parent, so a name never lies across the line to it', () => {
    const centre = (s: { x: number; y: number; w: number; h: number }) => [
      s.x + s.w / 2,
      s.y + s.h / 2,
    ]
    // away to the right: the right side first
    const right = labelSpots(0, 0, 10, 20, 6, 2, 0)
    expect(centre(right[0])[0]).toBeGreaterThan(10)
    // away upward (the canvas y grows down): above first
    const up = labelSpots(0, 0, 10, 20, 6, 2, -Math.PI / 2)
    expect(centre(up[0])[1]).toBeLessThan(-10)
    // the same spots, in another order, less the three sides facing straight at the parent
    expect(right).toHaveLength(labelSpots(0, 0, 10, 20, 6, 2).length - 3)
  })

  it('never offers the side facing straight at the parent, where the name would lie across the line to it', () => {
    const centre = (s: { x: number; y: number; w: number; h: number }) => [
      s.x + s.w / 2,
      s.y + s.h / 2,
    ]
    // the parent is to the left (away points right)
    for (const s of labelSpots(0, 0, 10, 20, 6, 2, 0)) {
      const [cx, cy] = centre(s)
      const straightLeft = cx < -10 && Math.abs(cy) < 3
      expect(straightLeft).toBe(false)
    }
  })

  it('starts with the corners on the parent’s side for a hub whose fan of lines runs outward', () => {
    const centre = (s: { x: number; y: number; w: number; h: number }) => [
      s.x + s.w / 2,
      s.y + s.h / 2,
    ]
    const spots = labelSpots(0, 0, 10, 20, 6, 2, 0, 'flank')
    for (const s of spots.slice(0, 2)) {
      const [cx, cy] = centre(s)
      expect(cx).toBeLessThan(0)
      expect(Math.abs(cy)).toBeGreaterThan(3)
    }
  })

  it('keeps every spot close to its node: a leader line is never longer than three names are tall', () => {
    const h = 20
    for (const s of labelSpots(0, 0, 10, 60, h, 3)) {
      const gapX = Math.max(0, Math.abs(s.x + s.w / 2) - s.w / 2 - 10)
      const gapY = Math.max(0, Math.abs(s.y + s.h / 2) - s.h / 2 - 10)
      expect(Math.max(gapX, gapY)).toBeLessThanOrEqual(3 * h)
    }
  })
})

describe('clearOfLines', () => {
  const spots = labelSpots(0, 0, 10, 80, 20, 3)
  it('drops the places a line from the node runs through, keeping the order of the rest', () => {
    // a line straight down from the node, as to a domain below the root
    const kept = clearOfLines(spots, [{ x1: 0, y1: 0, x2: 0, y2: 200 }])
    expect(kept[0]).toMatchObject({ y: -10 - 3 - 20 }) // above
    expect(kept.some((s) => s.x < 0 && s.x + s.w > 0 && s.y > 0)).toBe(false)
  })
  it('keeps every place when each one is crossed, rather than lose the name', () => {
    const only = [{ x: -40, y: 13, w: 80, h: 20, leader: false }]
    expect(clearOfLines(only, [{ x1: 0, y1: 0, x2: 0, y2: 200 }])).toEqual(only)
  })
})
