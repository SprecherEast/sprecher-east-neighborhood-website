import { describe, expect, it } from 'vitest'

import { drawFocusDots, pointOnLink } from './focusDots2d'
import { DOTS_PER_LINE } from './focusMotion'
import type { LinkLookInput } from './linkLook'
import type { Palette } from './palette'
import type { ViewLink, ViewNode } from './view'

const node = (id: string, x: number, y: number) => ({ id, x, y, tone: 0 }) as unknown as ViewNode
const a = node('a', 0, 0)
const b = node('b', 100, 0)
const palette = {
  dark: true,
  foreground: '#eeeeee',
  highlight: '#ffffff',
  tokens: { primary: '#22aa66' },
} as unknown as Palette
const styles = {
  layers: { code: { dash: 'solid', token: 'primary' } },
} as unknown as LinkLookInput['styles']
const link = (key: string, extra: Partial<ViewLink> = {}): ViewLink => ({
  key,
  source: a,
  target: b,
  layer: 'code',
  count: 1,
  ...extra,
})
const input = (over: Partial<LinkLookInput> = {}): LinkLookInput => ({
  palette,
  styles,
  focus: { nodes: new Set(['a', 'b']), links: new Set(['lit']) },
  particles: true,
  ...over,
})
function recorder() {
  const arcs: number[][] = []
  const ctx = {
    arcs,
    beginPath: () => undefined,
    arc: (x: number, y: number, r: number) => arcs.push([x, y, r]),
    fill: () => undefined,
    fillStyle: '',
  }
  return ctx as unknown as CanvasRenderingContext2D & { arcs: number[][] }
}

describe('pointOnLink', () => {
  it('runs straight with no control point, and bends through one', () => {
    expect(pointOnLink({ x: 0, y: 0 }, { x: 100, y: 0 }, null, 0.5)).toEqual({ x: 50, y: 0 })
    expect(pointOnLink({ x: 0, y: 0 }, { x: 100, y: 0 }, [50, 40], 0.5).y).toBeGreaterThan(0)
  })
})

describe('drawFocusDots', () => {
  it('draws a few dots on each lit relationship line, and none on the others', () => {
    const ctx = recorder()
    drawFocusDots(ctx, [link('lit'), link('other')], 1, input(), 1000)
    expect(ctx.arcs).toHaveLength(DOTS_PER_LINE)
  })

  it('draws nothing on the drill-down lines', () => {
    const ctx = recorder()
    drawFocusDots(ctx, [link('lit', { tree: true })], 1, input(), 1000)
    expect(ctx.arcs).toHaveLength(0)
  })

  it('draws nothing with nothing in focus, or with reduced motion or at rest', () => {
    for (const over of [{ focus: null }, { particles: false }]) {
      const ctx = recorder()
      drawFocusDots(ctx, [link('lit')], 1, input(over), 1000)
      expect(ctx.arcs).toHaveLength(0)
    }
  })

  it('keeps a dot the same size on screen at any zoom', () => {
    const near = recorder()
    const far = recorder()
    drawFocusDots(near, [link('lit')], 4, input(), 1000)
    drawFocusDots(far, [link('lit')], 1, input(), 1000)
    expect(near.arcs[0][2] * 4).toBeCloseTo(far.arcs[0][2])
  })
})
