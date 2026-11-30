import { describe, expect, it } from 'vitest'

import { drawNode, FADED_DOT_PX, type Look } from './paint2d'
import type { Palette } from './palette'
import type { ViewNode } from './view'

/** A canvas that only records the circles drawn. */
function recorder() {
  const arcs: number[] = []
  const gradient = { addColorStop: () => undefined }
  const ctx = {
    arcs,
    beginPath: () => undefined,
    arc: (_x: number, _y: number, r: number) => arcs.push(r),
    fill: () => undefined,
    stroke: () => undefined,
    setLineDash: () => undefined,
    createRadialGradient: () => gradient,
    roundRect: () => undefined,
    fillText: () => undefined,
  }
  return ctx as unknown as CanvasRenderingContext2D & { arcs: number[] }
}

const palette = {
  dark: false,
  background: '#ffffff',
  foreground: '#111111',
  highlight: '#ffffff',
  muted: '#666666',
  card: '#ffffff',
  font: 'sans-serif',
  tokens: {},
} as unknown as Palette
const area: ViewNode = {
  id: 'c:big',
  part: -1,
  level: 'cluster',
  module: 'site',
  collapsed: true,
  cluster: 'big',
  group: 'big',
  label: 'Big',
  kind: 'area',
  tone: 0,
  size: 150,
  radius: 36,
  x: 0,
  y: 0,
}

describe('drawNode', () => {
  it('draws a faded area as a small dot, never a large pale disc behind the focus', () => {
    const look: Look = {
      palette,
      areas: ['#336699'],
      focus: { nodes: new Set(['other']), links: new Set() },
      selected: 'other',
    }
    for (const k of [0.5, 1, 3]) {
      const ctx = recorder()
      drawNode(ctx, area, k, look)
      expect(ctx.arcs).toHaveLength(1)
      expect(ctx.arcs[0] * k).toBeLessThanOrEqual(FADED_DOT_PX)
    }
  })

  it('draws a lit area at its full size', () => {
    const ctx = recorder()
    drawNode(ctx, area, 1, { palette, areas: ['#336699'], focus: null, selected: null })
    expect(Math.max(...ctx.arcs)).toBeGreaterThanOrEqual(area.radius)
  })
})
