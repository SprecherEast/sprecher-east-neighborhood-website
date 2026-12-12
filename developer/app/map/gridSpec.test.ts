import { describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { drawGrid, GRID, gridAlpha, gridDots } from './gridSpec'
import { palette } from './paint2d.testkit'

describe('the agreed background grid', () => {
  it('has dots every 70 world units, shown from k 0.22', () => {
    expect(GRID.step).toBe(70)
    expect(gridAlpha(0.2)).toBe(0)
    expect(gridAlpha(0.22)).toBeCloseTo(0)
  })

  it('has alpha 0.07 * clamp((k - 0.22) * 3, 0, 1)', () => {
    expect(gridAlpha(0.3)).toBeCloseTo(0.07 * 0.24)
    expect(gridAlpha(0.6)).toBeCloseTo(0.07)
    expect(gridAlpha(3)).toBeCloseTo(0.07)
  })

  it('puts a dot on every multiple of 70 inside the view', () => {
    const dots = gridDots({ x0: -10, y0: 60, x1: 150, y1: 150 })
    expect(dots).toEqual([
      { x: 0, y: 70 },
      { x: 70, y: 70 },
      { x: 140, y: 70 },
      { x: 0, y: 140 },
      { x: 70, y: 140 },
      { x: 140, y: 140 },
    ])
  })

  it('draws nothing below k 0.22, and dots of radius 1.3 / k in the theme’s muted colour above it', () => {
    const none = recorder()
    drawGrid(none, 0.2, { x0: 0, y0: 0, x1: 500, y1: 500 }, palette)
    expect(none.ops).toHaveLength(0)
    const ctx = recorder()
    drawGrid(ctx, 1, { x0: 0, y0: 0, x1: 100, y1: 100 }, palette)
    const arcs = ctx.ops.filter((o) => o.name === 'arc')
    expect(arcs).toHaveLength(4)
    expect(arcs[0].args[2]).toBeCloseTo(1.3)
    const fill = ctx.ops.find((o) => o.name === 'fill')
    expect(fill?.fillStyle).toBe('rgba(102, 102, 102, 0.07)')
  })
})
