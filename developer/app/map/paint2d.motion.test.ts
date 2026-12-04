import { describe, expect, it } from 'vitest'

import { drawNode, type Look } from './paint2d'
import { area, palette } from './paint2d.testkit'
import type { ViewNode } from './view'

/** A canvas that records where each circle is drawn, and every scale applied. */
function placed() {
  const circles: { x: number; y: number; r: number }[] = []
  const scales: number[] = []
  const gradient = { addColorStop: () => undefined }
  const ctx = {
    circles,
    scales,
    save: () => undefined,
    restore: () => undefined,
    translate: () => undefined,
    scale: (s: number) => scales.push(s),
    beginPath: () => undefined,
    arc: (x: number, y: number, r: number) => circles.push({ x, y, r }),
    fill: () => undefined,
    stroke: () => undefined,
    setLineDash: () => undefined,
    createRadialGradient: () => gradient,
    roundRect: () => undefined,
    fillText: () => undefined,
  }
  return ctx as unknown as CanvasRenderingContext2D & { circles: typeof circles; scales: number[] }
}

describe('drawNode, pinned and growing', () => {
  const look: Look = { palette, areas: ['#336699'], focus: null, selected: null }
  const part: ViewNode = { ...area, id: 'p1', part: 1, level: 'part', collapsed: false, radius: 6 }

  it('draws a small dot under a pinned part, and none under a free one', () => {
    const free = placed()
    drawNode(free, part, 1, look)
    const pinned = placed()
    drawNode(pinned, { ...part, fx: 0, fy: 0 }, 1, look)
    expect(pinned.circles.length).toBe(free.circles.length + 1)
    const dot = pinned.circles[pinned.circles.length - 1]
    expect(dot.y).toBeGreaterThan((part.y ?? 0) + part.radius)
    expect(dot.r).toBeLessThan(part.radius)
  })

  it('does not count the null pin the graph library writes', () => {
    const ctx = placed()
    const free = placed()
    drawNode(free, part, 1, look)
    drawNode(ctx, { ...part, fx: null, fy: null } as unknown as ViewNode, 1, look)
    expect(ctx.circles.length).toBe(free.circles.length)
  })

  it('draws nothing for a part that has not begun to grow, and scales one that is growing', () => {
    const none = placed()
    drawNode(none, part, 1, look, { now: 0, animate: false, grow: 0 })
    expect(none.circles).toHaveLength(0)
    const half = placed()
    drawNode(half, part, 1, look, { now: 0, animate: false, grow: 0.5 })
    expect(half.scales).toContain(0.5)
    const full = placed()
    drawNode(full, part, 1, look, { now: 0, animate: false, grow: 1 })
    expect(full.scales).toHaveLength(0)
  })

  it('grows a node past its size a little with the overshoot', () => {
    const over = placed()
    drawNode(over, part, 1, look, { now: 0, animate: false, grow: 1.08 })
    expect(over.scales).toContain(1.08)
  })
})
