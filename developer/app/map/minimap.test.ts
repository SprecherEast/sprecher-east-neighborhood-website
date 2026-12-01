import { describe, expect, it } from 'vitest'

import { miniFrame, miniToGraph, viewRect, type MiniFrame } from './minimap'

describe('miniFrame', () => {
  it('puts a map of one node, the root alone, in the middle of the overview', () => {
    const f = miniFrame([{ x: 0, y: 0 }], 200, 128) as MiniFrame
    expect(f.ox).toBeCloseTo(100)
    expect(f.oy).toBeCloseTo(64)
  })

  it('fits every node inside the minimap, centred', () => {
    const f = miniFrame(
      [
        { x: -100, y: 0 },
        { x: 100, y: 50 },
      ],
      220,
      120,
      10,
    )
    expect(f).not.toBeNull()
    const frame = f as NonNullable<typeof f>
    expect(frame.scale).toBeCloseTo(1)
    expect(-100 * frame.scale + frame.ox + (100 * frame.scale + frame.ox)).toBeCloseTo(220)
  })

  it('keeps one frame while the view moves, so a drag of several steps lands where the pointer is', () => {
    const nodes = [
      { x: 0, y: 0 },
      { x: 400, y: 200 },
    ]
    const frame = miniFrame(nodes, 200, 120, 8) as NonNullable<ReturnType<typeof miniFrame>>
    // the pointer moves by ten pixels five times: each step moves the view by the same graph distance
    const centres = [0, 1, 2, 3, 4, 5].map((i) => miniToGraph(frame, 50 + i * 10, 60))
    const steps = centres.slice(1).map((c, i) => c.x - centres[i].x)
    for (const step of steps) expect(step).toBeCloseTo(steps[0])
    // and the frame does not depend on where the view is
    expect(miniFrame(nodes, 200, 120, 8)).toEqual(frame)
  })

  it('turns a click on the minimap back into a point of the graph', () => {
    const f = miniFrame(
      [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      120,
      120,
      10,
    )
    expect(f && miniToGraph(f, 60, 60)).toEqual({ x: 50, y: 50 })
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

  it('draws no rectangle while every node is on screen, so it never shows as two stray lines', () => {
    expect(viewRect(frame, { x: -400, y: -100, w: 900, h: 300 }, 200, 128)).toBeNull()
  })

  it('draws the part on screen, kept inside the overview', () => {
    const r = viewRect(frame, { x: 50, y: -100, w: 900, h: 300 }, 200, 128)
    expect(r).not.toBeNull()
    const { x, y, w, h } = r as { x: number; y: number; w: number; h: number }
    expect(x).toBeGreaterThan(8)
    expect(x + w).toBeLessThanOrEqual(200)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y + h).toBeLessThanOrEqual(128)
  })

  it('draws a small view as it is', () => {
    const r = viewRect(frame, { x: 10, y: 10, w: 20, h: 10 }, 200, 128)
    expect(r?.w).toBeCloseTo(20 * frame.scale)
  })
})
