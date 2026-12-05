import { describe, expect, it } from 'vitest'

import {
  dotRadius,
  MINIMAP,
  miniFrame,
  miniToGraph,
  minimapSize,
  viewRect,
  type MiniFrame,
  overviewShown,
} from './minimap'
import { DESKTOP_QUERY, PHONE_PX } from './useMediaQuery'

describe('the agreed overview', () => {
  it('is 220 x 150, and 150 x 100 on a phone', () => {
    expect(minimapSize(false)).toEqual({ w: 220, h: 150 })
    expect(minimapSize(true)).toEqual({ w: 150, h: 100 })
  })

  it('takes the map’s one phone threshold, the theme’s md breakpoint the panels float from', () => {
    expect(PHONE_PX).toBe(768)
    expect(DESKTOP_QUERY).toBe(`(min-width: ${PHONE_PX / 16}rem)`)
    expect(DESKTOP_QUERY).toBe('(min-width: 48rem)')
  })

  it('draws tree lines at alpha 0.25, 1 wide, and dots at 0.9 of their node’s strength', () => {
    expect(MINIMAP.treeAlpha).toBe(0.25)
    expect(MINIMAP.treeWidth).toBe(1)
    expect(MINIMAP.dotAlpha).toBe(0.9)
  })

  it('has dots of radius max(1.2, r * scale * 1.2)', () => {
    expect(dotRadius(1, 0.1)).toBe(1.2)
    expect(dotRadius(30, 0.5)).toBeCloseTo(18)
  })

  it('draws the part on screen with a fill of 0.08 of the accent and a 1.2 wide stroke at 0.75', () => {
    expect(MINIMAP.viewFill).toBe(0.08)
    expect(MINIMAP.viewStroke).toEqual({ alpha: 0.75, width: 1.2 })
  })

  it('redraws every other frame', () => {
    expect(MINIMAP.everyMs).toBeGreaterThanOrEqual(32)
    expect(MINIMAP.everyMs).toBeLessThanOrEqual(34)
  })
})

describe('miniFrame', () => {
  it('puts a map of one node, the root alone, in the middle of the overview', () => {
    const f = miniFrame([{ x: 0, y: 0 }], 200, 128) as MiniFrame
    expect(f.ox).toBeCloseTo(100)
    expect(f.oy).toBeCloseTo(64)
  })

  it('keeps 80 graph units round the map, scaled to fit, centred', () => {
    const f = miniFrame(
      [
        { x: -100, y: 0 },
        { x: 100, y: 50 },
      ],
      360,
      210,
    ) as MiniFrame
    // 200 + 2 * 80 wide, 50 + 2 * 80 tall: the width decides
    expect(f.scale).toBeCloseTo(1)
    expect(-100 * f.scale + f.ox).toBeCloseTo(80)
    expect(100 * f.scale + f.ox).toBeCloseTo(280)
    expect(f.nodes.y0 + (210 - f.nodes.y1)).toBeCloseTo(210 - 50)
  })

  it('keeps one frame while the view moves, so a drag of several steps lands where the pointer is', () => {
    const nodes = [
      { x: 0, y: 0 },
      { x: 400, y: 200 },
    ]
    const frame = miniFrame(nodes, 200, 120) as MiniFrame
    const centres = [0, 1, 2, 3, 4, 5].map((i) => miniToGraph(frame, 50 + i * 10, 60))
    const steps = centres.slice(1).map((c, i) => c.x - centres[i].x)
    for (const step of steps) expect(step).toBeCloseTo(steps[0])
    expect(miniFrame(nodes, 200, 120)).toEqual(frame)
  })

  it('turns a click on the minimap back into a point of the graph', () => {
    const f = miniFrame(
      [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      120,
      120,
    )
    const p = miniToGraph(f as MiniFrame, 60, 60)
    expect(p.x).toBeCloseTo(50)
    expect(p.y).toBeCloseTo(50)
  })

  it('draws nothing before the nodes have places', () => {
    expect(miniFrame([{}], 100, 100)).toBeNull()
  })
})

describe('viewRect', () => {
  const frame = miniFrame(
    [
      { x: 0, y: 0 },
      { x: 100, y: 50 },
    ],
    200,
    128,
  ) as MiniFrame

  it('draws the part on screen, kept inside the overview, even when it holds the whole map', () => {
    const r = viewRect(frame, { x: -400, y: -100, w: 900, h: 300 }, 200, 128)
    expect(r).toEqual({ x: 0, y: 0, w: 200, h: 128 })
  })

  it('keeps a part that runs off one side inside the overview', () => {
    const r = viewRect(frame, { x: 50, y: -100, w: 900, h: 300 }, 200, 128)
    const { x, w } = r as { x: number; w: number }
    expect(x).toBeGreaterThan(8)
    expect(x + w).toBe(200)
  })

  it('draws a small view as it is', () => {
    const r = viewRect(frame, { x: 10, y: 10, w: 20, h: 10 }, 200, 128)
    expect(r?.w).toBeCloseTo(20 * frame.scale)
  })

  it('draws nothing for a view off the map altogether', () => {
    expect(viewRect(frame, { x: 9000, y: 0, w: 10, h: 10 }, 200, 128)).toBeNull()
  })
})

describe('overviewShown', () => {
  it('shows in the flat view, and on a phone not while the details are open', () => {
    expect(overviewShown({ dimension: '2d', desktop: true, detailsOpen: true })).toBe(true)
    expect(overviewShown({ dimension: '2d', desktop: false, detailsOpen: false })).toBe(true)
    expect(overviewShown({ dimension: '2d', desktop: false, detailsOpen: true })).toBe(false)
    expect(overviewShown({ dimension: '3d', desktop: true, detailsOpen: false })).toBe(false)
  })
})
