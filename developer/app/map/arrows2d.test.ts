import { describe, expect, it } from 'vitest'

import { ARROW_AT, drawArrowhead } from './arrows2d'
import { linkWidth } from './linkLook'
import type { Palette } from './palette'
import { buildStyles, NODE_TOKENS } from './style'
import type { ViewLink, ViewNode } from './view'

/** A canvas that records the points of every filled path. */
function recorder() {
  const shapes: { x: number; y: number }[][] = []
  let path: { x: number; y: number }[] = []
  const ctx = {
    beginPath: () => (path = []),
    moveTo: (x: number, y: number) => path.push({ x, y }),
    lineTo: (x: number, y: number) => path.push({ x, y }),
    closePath: () => undefined,
    fill: () => shapes.push(path),
    set fillStyle(_v: string) {},
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, shapes }
}

const input = {
  palette: {
    tokens: Object.fromEntries(NODE_TOKENS.map((t) => [t, '#336699'])),
  } as unknown as Palette,
  styles: buildStyles(['structure']),
  focus: null,
  particles: false,
  areas: ['#14805a'],
}
const root = { id: 'root', level: 'root', x: 0, y: 0 } as ViewNode
const domain = { id: 'm:site', level: 'module', tone: 0, x: 200, y: 0 } as ViewNode
const opens = {
  key: 'root|m:site|tree',
  source: root,
  target: domain,
  layer: 'structure',
  count: 1,
  tree: true,
} as ViewLink

describe('drawArrowhead', () => {
  for (const k of [0.3, 1, 2.5]) {
    it(`draws a head clearly wider than the line, the same size on screen at zoom ${k}`, () => {
      const { ctx, shapes } = recorder()
      drawArrowhead(ctx, opens, k, input)
      expect(shapes).toHaveLength(1)
      const [tip, left, , right] = shapes[0]
      // the head's base, in screen pixels
      const base = Math.hypot((left.x - right.x) * k, (left.y - right.y) * k)
      expect(base).toBeGreaterThan(linkWidth(opens, null) * 2.5)
      expect(base).toBeGreaterThanOrEqual(8)
      // it points toward the target, along the line
      expect(tip.x).toBeGreaterThan(left.x)
      expect(Math.abs(tip.y)).toBeLessThan(1e-9)
      expect(tip.x).toBeCloseTo(200 * ARROW_AT + 6 / k, 0)
    })
  }

  it('draws nothing on a link that carries no arrowhead now', () => {
    const { ctx, shapes } = recorder()
    const quiet = { ...opens, source: { ...root, level: 'cluster' } } as ViewLink
    drawArrowhead(ctx, quiet, 1, input)
    expect(shapes).toHaveLength(0)
  })
})
