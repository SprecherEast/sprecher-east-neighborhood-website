import { describe, expect, it } from 'vitest'

import { canFrame, FIT_MARGIN, fitView, freeRoom, LABEL_ROOM, SPOKE_SHARE } from './fitView'

const limits = { minZoom: 0.1, maxZoom: 4 }
const square = [
  { x: -100, y: -100, radius: 10, labelPx: 0 },
  { x: 100, y: 100, radius: 10, labelPx: 0 },
]

describe('fitView', () => {
  it('shows every node, with its size and room for its name, inside the free room', () => {
    const free = { x: 0, y: 0, w: 800, h: 600 }
    const fit = fitView(square, free, 800, 600, limits)
    expect(fit).not.toBeNull()
    const k = fit?.k ?? 0
    expect(220 * k).toBeLessThanOrEqual(600 - 2 * FIT_MARGIN + 0.001)
    expect(220 * k).toBeGreaterThan(600 - 2 * FIT_MARGIN - 1)
    expect(fit?.x).toBeCloseTo(0, 5)
    expect(fit?.y).toBeCloseTo(0, 5)
  })

  it('keeps room for the names below the nodes that have one', () => {
    const named = square.map((n) => ({ ...n, labelPx: 40 }))
    const k = fitView(named, { x: 0, y: 0, w: 800, h: 600 }, 800, 600, limits)?.k ?? 0
    expect(220 * k + 2 * LABEL_ROOM).toBeLessThanOrEqual(600 - 2 * FIT_MARGIN + 0.001)
  })

  it('keeps half of each name free beside its node, not the widest one at every edge', () => {
    const free = { x: 0, y: 0, w: 400, h: 2000 }
    const one = [
      { x: -100, y: 0, radius: 10, labelPx: 20 },
      { x: 100, y: 0, radius: 10, labelPx: 200 },
    ]
    const k = fitView(one, free, 400, 2000, limits)?.k ?? 0
    expect(200 * k + 10 * k * 2 + 10 + 100).toBeLessThanOrEqual(400 - 2 * FIT_MARGIN + 0.001)
    expect(200 * k + 10 * k * 2 + 10 + 100).toBeGreaterThan(400 - 2 * FIT_MARGIN - 1)
  })

  it('centres the nodes in the free room, not under a bar that covers the top', () => {
    const free = { x: 0, y: 100, w: 800, h: 500 }
    const fit = fitView(square, free, 800, 600, limits)
    const k = fit?.k ?? 1
    // the graph point at the drawing's middle sits above the nodes' middle, by half the bar, so they move down
    expect(fit?.y).toBeCloseTo(-50 / k, 5)
  })

  it('stays within the zoom limits, and gives up with nothing to frame', () => {
    const one = [{ x: 0, y: 0, radius: 1, labelPx: 0 }]
    expect(fitView(one, { x: 0, y: 0, w: 800, h: 600 }, 800, 600, limits)?.k).toBe(4)
    expect(fitView([], { x: 0, y: 0, w: 800, h: 600 }, 800, 600, limits)).toBeNull()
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

describe('fitView with names set along their spokes', () => {
  it('keeps room for the whole name on every side of a node whose name runs outward', () => {
    const free = { x: 0, y: 0, w: 400, h: 400 }
    const limits = { minZoom: 0.1, maxZoom: 8 }
    const node = (x: number, y: number, radial: boolean) => ({
      x,
      y,
      radius: 4,
      labelPx: 120,
      radial,
    })
    const flat = fitView([node(0, -100, false), node(0, 100, false)], free, 400, 400, limits)
    const spoke = fitView([node(0, -100, true), node(0, 100, true)], free, 400, 400, limits)
    expect(spoke?.k ?? 0).toBeLessThan(flat?.k ?? 0)
  })

  it('always finds a zoom that fits names along spokes, even in a short room', () => {
    const free = { x: 0, y: 0, w: 1000, h: 300 }
    const node = (x: number, y: number) => ({ x, y, radius: 4, labelPx: 150, radial: true })
    const fit = fitView([node(0, -500), node(0, 500)], free, 1000, 300, {
      minZoom: 0.01,
      maxZoom: 8,
    })
    expect(fit?.k ?? 0).toBeGreaterThan(0.1)
  })

  it('keeps at most about a fifth of the room for a name along a spoke, so the rings still fit a phone', () => {
    const free = { x: 0, y: 0, w: 390, h: 600 }
    const limits = { minZoom: 0.01, maxZoom: 8 }
    const at = (x: number) => ({ x, y: 0, radius: 4, labelPx: 300, radial: true })
    const fit = fitView([at(-1000), at(1000)], free, 390, 600, limits)
    // the two nodes and a fifth of the width at each side fit inside the room
    expect((fit?.k ?? 0) * 2000).toBeGreaterThan(390 - 2 * FIT_MARGIN - 2 * SPOKE_SHARE * 390 - 10)
  })
})

describe('canFrame', () => {
  it('frames in a room with space for a node and its name each way, never in a sliver at an edge', () => {
    expect(canFrame({ x: 0, y: 0, w: 390, h: 300 })).toBe(true)
    expect(canFrame({ x: 382, y: 0, w: 8, h: 342 })).toBe(false)
    expect(canFrame({ x: 0, y: 0, w: 390, h: 40 })).toBe(false)
  })
})
