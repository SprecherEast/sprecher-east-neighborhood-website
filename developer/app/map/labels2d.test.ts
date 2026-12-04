import { describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { degreeOf, drawLabels } from './labels2d'
import type { Look } from './paint2d'
import { palette } from './paint2d.testkit'
import type { ViewNode } from './view'

const pal = {
  ...palette,
  background: '#101418',
  foreground: '#eeeeee',
} as unknown as typeof palette
const look = (over: Partial<Look> = {}): Look => ({
  palette: pal,
  areas: ['#336699'],
  focus: null,
  selected: null,
  ...over,
})
const node = (
  id: string,
  level: ViewNode['level'],
  x: number,
  over: Partial<ViewNode> = {},
): ViewNode =>
  ({ id, label: id, level, kind: 'ui', x, y: 0, radius: 10, tone: 0, ...over }) as ViewNode
const input = { dim: () => 1, ap: () => 1, degree: () => 0 }
const texts = (ctx: ReturnType<typeof recorder>) =>
  ctx.ops.filter((o) => o.name === 'fillText').map((o) => o.args[0])

describe('drawLabels, to the agreed spec', () => {
  it('centres each name under its node at y + r + 5 / k, level, with a halo 3.5 / k wide in the page’s colour first', () => {
    const ctx = recorder()
    drawLabels(ctx, [node('Cache', 'part', 40, { y: 20 })], 2, look(), input)
    const [halo, fill] = ctx.ops.filter((o) => o.name === 'strokeText' || o.name === 'fillText')
    expect(halo.name).toBe('strokeText')
    expect(halo.args).toEqual(['Cache', 40, 20 + 10 + 2.5])
    expect(halo.lineWidth).toBeCloseTo(3.5 / 2)
    expect(halo.strokeStyle).toBe('rgba(16, 20, 24, 0.9)')
    expect(fill.args).toEqual(['Cache', 40, 32.5])
    expect(ctx.ops.some((o) => o.name === 'rotate')).toBe(false)
  })

  it('draws every name with no letter spacing, whatever the canvas had been given', () => {
    const ctx = recorder() as CanvasRenderingContext2D & { letterSpacing: string }
    ctx.letterSpacing = '4px'
    drawLabels(ctx, [node('Cache', 'part', 40), node('Queue', 'part', 400)], 2, look(), input)
    expect(ctx.letterSpacing).toBe('0px')
    expect(ctx.fontKerning).toBe('normal')
    expect(ctx.textRendering).toBe('geometricPrecision')
  })

  it('sets size and weight by kind, in world units', () => {
    const ctx = recorder()
    drawLabels(
      ctx,
      [node('Site', 'root', 0), node('Mod', 'module', 300), node('Area', 'cluster', 600)],
      1,
      look(),
      input,
    )
    const fonts = ctx.ops.filter((o) => o.name === 'fillText').map((o) => o.font)
    expect(fonts).toEqual(['700 17px sans-serif', '700 15px sans-serif', '600 12.5px sans-serif'])
  })

  it('shows only what the zoom rules allow', () => {
    const nodes = [
      node('Dom', 'module', 0),
      node('Area', 'cluster', 200),
      node('Part', 'part', 400),
    ]
    const far = recorder()
    drawLabels(far, nodes, 0.2, look(), input)
    expect(texts(far)).toEqual(['Dom'])
    const mid = recorder()
    drawLabels(mid, nodes, 0.5, look(), input)
    expect(texts(mid)).toEqual(['Dom', 'Area'])
    const near = recorder()
    drawLabels(near, nodes, 1, look(), input)
    expect(texts(near)).toEqual(['Dom', 'Area', 'Part'])
  })

  it('cuts a long name, except the selected one', () => {
    const long = 'z'.repeat(45)
    const cut = recorder()
    drawLabels(cut, [node('p1', 'part', 0, { label: long })], 1, look(), input)
    expect(texts(cut)).toEqual([`${'z'.repeat(36)}…`])
    const kept = recorder()
    drawLabels(kept, [node('p1', 'part', 0, { label: long })], 1, look({ selected: 'p1' }), input)
    expect(texts(kept)).toEqual([long])
  })

  it('skips a name that would overlap one placed, the more important placed first', () => {
    const nodes = [
      node('Part', 'part', 0, { label: 'Part' }),
      node('Area', 'cluster', 5, { label: 'Area' }),
      node('Far', 'part', 500, { label: 'Far' }),
    ]
    const ctx = recorder()
    drawLabels(ctx, nodes, 1, look(), input)
    expect(texts(ctx)).toEqual(['Area', 'Far'])
  })

  it('never skips the centre, a domain, the selected or the hovered part for an overlap', () => {
    const nodes = [
      node('Area', 'cluster', 0),
      node('Dom', 'module', 3),
      node('Sel', 'part', 6),
      node('Hov', 'part', 9),
    ]
    const ctx = recorder()
    drawLabels(ctx, nodes, 1, look({ selected: 'Sel', hovered: 'Hov' }), input)
    expect(texts(ctx).sort()).toEqual(['Dom', 'Hov', 'Sel'].sort())
  })

  it('draws at dim * min(1, ap), and not at all while the node has barely appeared', () => {
    const ctx = recorder()
    drawLabels(ctx, [node('A', 'module', 0), node('B', 'module', 500)], 1, look(), {
      ...input,
      dim: (id) => (id === 'A' ? 0.14 : 1),
      ap: (id) => (id === 'B' ? 0.2 : 1),
    })
    expect(texts(ctx)).toEqual(['A'])
    expect(ctx.ops.find((o) => o.name === 'fillText')?.globalAlpha).toBe(0.14)
  })

  it('tints an area’s name by its colour, and a part’s is the text colour', () => {
    const ctx = recorder()
    drawLabels(ctx, [node('Area', 'cluster', 0), node('Part', 'part', 500)], 1, look(), input)
    const fills = ctx.ops.filter((o) => o.name === 'fillText').map((o) => o.fillStyle)
    expect(fills[0]).toBe('#87a3bf')
    expect(fills[1]).toBe('#eeeeee')
  })
})

describe('degreeOf', () => {
  it('counts the lines touching each node, by id or by node', () => {
    const a = node('a', 'part', 0)
    const degree = degreeOf([
      { key: '1', source: a, target: 'b', layer: 'x', count: 1 },
      { key: '2', source: 'b', target: 'c', layer: 'x', count: 1 },
    ])
    expect([degree('a'), degree('b'), degree('c'), degree('zz')]).toEqual([1, 2, 1, 0])
  })
})
