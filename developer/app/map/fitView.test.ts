import { describe, expect, it } from 'vitest'

import { canFrame, fitView, freeRoom } from './fitView'

const limits = { minZoom: 0.1, maxZoom: 4 }
const square = [
  { x: -100, y: -100, radius: 10 },
  { x: 100, y: 100, radius: 10 },
]

describe('fitView', () => {
  const free = { x: 0, y: 0, w: 800, h: 600 }

  it('fits the bounding box with radii and 20 below, in the free room less 120 across and 140 down', () => {
    const fit = fitView(square, free, 800, 600, limits)
    // the box is 220 wide and 240 tall (20 more below): the height limits it
    expect(fit?.k).toBeCloseTo(Math.min((800 - 120) / 220, (600 - 140) / 240))
    expect(fit?.x).toBeCloseTo(0, 5)
    expect(fit?.y).toBeCloseTo(10, 5)
  })

  it('keeps 40% of a narrow room, a phone, across, so the long names at the sides stay inside it', () => {
    const phone = { x: 0, y: 0, w: 390, h: 700 }
    const fit = fitView(square, phone, 390, 700, limits)
    // the box is 220 wide: 390 less 40% (156) across, against 700 less 140 down for 240 tall
    expect(fit?.k).toBeCloseTo(Math.min((390 - 0.4 * 390) / 220, (700 - 140) / 240))
  })

  it('centres the nodes in the free room, not under a bar that covers the top', () => {
    const fit = fitView(square, { x: 0, y: 100, w: 800, h: 500 }, 800, 600, limits)
    const k = fit?.k ?? 1
    expect(fit?.y).toBeCloseTo(10 - 50 / k, 5)
  })

  it('stays within the zoom limits, and gives up with nothing to frame', () => {
    expect(fitView(square, free, 800, 600, { minZoom: 3, maxZoom: 4 })?.k).toBe(3)
    expect(fitView([{ x: 0, y: 0, radius: 1 }], free, 800, 600, limits)?.k).toBe(4)
    expect(fitView([], free, 800, 600, limits)).toBeNull()
    expect(fitView(square, { x: 0, y: 0, w: 0, h: 0 }, 800, 600, limits)).toBeNull()
  })
})

describe('freeRoom', () => {
  const drawing = { x: 0, y: 0, w: 1000, h: 800 }

  it('keeps the room under a bar along the top and above a legend along the bottom', () => {
    const free = freeRoom(drawing, [
      { x: 10, y: 10, w: 340, h: 50 },
      { x: 300, y: 620, w: 600, h: 170 },
    ])
    expect(free).toEqual({ x: 0, y: 60, w: 1000, h: 560 })
  })

  it('ignores what lies outside the drawing and the tall side panels', () => {
    const free = freeRoom({ x: 400, y: 0, w: 600, h: 800 }, [
      { x: 10, y: 10, w: 340, h: 760 },
      { x: 10, y: 600, w: 300, h: 100 },
    ])
    expect(free).toEqual({ x: 0, y: 0, w: 600, h: 800 })
  })

  it('keeps the largest free room around panels in the corners, beside them where that gives more than below', () => {
    // a reduced controls panel at the top left, the overview at the bottom right, the folded legend at the bottom left
    const free = freeRoom({ x: 0, y: 0, w: 1024, h: 736 }, [
      { x: 12, y: 12, w: 344, h: 222 },
      { x: 798, y: 530, w: 214, h: 163 },
      { x: 12, y: 670, w: 122, h: 54 },
    ])
    expect(free).toEqual({ x: 356, y: 0, w: 668, h: 530 })
  })

  it('keeps the room above a sheet across the whole width, even a tall one, as the details are on a phone', () => {
    const phone = { x: 0, y: 0, w: 390, h: 760 }
    const free = freeRoom(phone, [
      { x: 8, y: 8, w: 374, h: 120 },
      { x: 8, y: 380, w: 374, h: 372 },
    ])
    expect(free).toEqual({ x: 0, y: 128, w: 390, h: 252 })
  })
})

describe('the opening fit shows every part on screen', () => {
  // the extents of the real opening view (centre, domains, areas), and the free room at two screen sizes
  const parts = [
    { x: -823, y: -212, radius: 13 },
    { x: 447, y: 300, radius: 22 },
    { x: 100, y: 1149, radius: 13 },
    { x: -200, y: 700, radius: 30 },
    { x: 0, y: 0, radius: 30 },
  ]
  it.each([
    ['1440 wide', { x: 0, y: 58, w: 1072, h: 603.5 }, 1072, 868],
    ['390 wide', { x: 0, y: 200, w: 390, h: 560 }, 390, 760],
  ])('at %s', (_name, free, width, height) => {
    const view = fitView(parts, free, width, height, { minZoom: 0.08, maxZoom: 1 })
    expect(view).not.toBeNull()
    const { k, x, y } = view as { k: number; x: number; y: number }
    for (const p of parts) {
      const [sx, sy] = [(p.x - x) * k + width / 2, (p.y - y) * k + height / 2]
      expect(sx - p.radius * k).toBeGreaterThanOrEqual(free.x)
      expect(sx + p.radius * k).toBeLessThanOrEqual(free.x + free.w)
      expect(sy - p.radius * k).toBeGreaterThanOrEqual(free.y)
      expect(sy + p.radius * k).toBeLessThanOrEqual(free.y + free.h)
    }
  })
})

describe('canFrame', () => {
  it('frames in a room with space for a node and its name each way, never in a sliver at an edge', () => {
    expect(canFrame({ x: 0, y: 0, w: 390, h: 300 })).toBe(true)
    expect(canFrame({ x: 382, y: 0, w: 8, h: 342 })).toBe(false)
    expect(canFrame({ x: 0, y: 0, w: 390, h: 40 })).toBe(false)
  })
})
