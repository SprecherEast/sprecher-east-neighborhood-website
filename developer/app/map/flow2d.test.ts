import { describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { drawLine, type LineInput } from './flow2d'
import type { Look } from './paint2d'
import { palette } from './paint2d.testkit'
import { buildStyles, NODE_TOKENS } from './style'
import type { ViewLink, ViewNode } from './view'

const tokens = Object.fromEntries(NODE_TOKENS.map((t) => [t, '#336699']))
const pal = { ...palette, tokens: { ...tokens, 'chart-5': '#8f6a00' } } as unknown as typeof palette
const styles = buildStyles(['structure', 'code', 'api', 'data', 'docs'])
const node = (id: string, x: number, level: ViewNode['level'] = 'part'): ViewNode =>
  ({ id, x, y: 0, level, radius: 8, tone: 0, kind: 'ui', part: 1, collapsed: false }) as ViewNode
const a = node('a', 0)
const b = node('b', 100)
const link = (layer: string, over: Partial<ViewLink> = {}): ViewLink => ({
  key: `a|b|${layer}`,
  source: a,
  target: b,
  layer,
  count: 1,
  ...over,
})
// a part is in focus that touches none of the lines drawn: they are lit as in the middle of a visit
const lit = {
  nodes: new Set<string>(),
  links: new Set<string>(),
  traced: false,
} as unknown as Look['focus']
const input = (over: Partial<LineInput> & { focus?: Look['focus'] } = {}): LineInput => {
  const { focus = lit, ...rest } = over
  return {
    look: { palette: pal, areas: ['#112233'], focus, selected: null },
    styles,
    animate: true,
    dim: () => 1,
    ap: () => 1,
    ...rest,
  }
}
const hot = (l: ViewLink) => ({
  nodes: new Set(['a', 'b']),
  links: new Set([l.key]),
  traced: false,
})
const stroke = (ctx: ReturnType<typeof recorder>) => ctx.ops.filter((o) => o.name === 'stroke')

describe('drawLine, to the agreed spec', () => {
  it('curves every line, its control point on the perpendicular, bent 0.16 of its length', () => {
    const ctx = recorder()
    drawLine(ctx, link('code'), 1, input(), 0)
    const curve = ctx.ops.find((o) => o.name === 'quadraticCurveTo')
    expect(curve?.args).toEqual([50, 16, 100, 0])
  })

  it('draws a relationship at its type’s alpha and width, damped by the zoom', () => {
    const ctx = recorder()
    drawLine(ctx, link('code', { count: 3 }), 1, input(), 0)
    const [line] = stroke(ctx)
    expect(line.strokeStyle).toBe('rgba(51, 102, 153, 0.42)')
    expect(line.lineWidth).toBeCloseTo(1.1 + 0.9 * 2)
    const far = recorder()
    drawLine(far, link('code'), 0.1, input(), 0)
    expect(stroke(far)[0].lineWidth).toBeCloseTo((1.1 + 0.9) / Math.sqrt(0.35))
  })

  it('draws its dashes by type, divided by the zoom, and keeps them still while the line is not hot', () => {
    const ctx = recorder()
    drawLine(ctx, link('code'), 2, input(), 4000)
    const [line] = stroke(ctx)
    expect(line.lineDash).toEqual([2, 2])
    expect(line.lineDashOffset).toBe(0)
  })

  it('draws a data line solid, thinner and fainter', () => {
    const ctx = recorder()
    drawLine(ctx, link('data'), 1, input(), 0)
    const [line] = stroke(ctx)
    expect(line.lineDash).toEqual([])
    expect(line.lineWidth).toBeCloseTo(0.9 + 0.9)
    expect(line.strokeStyle).toBe('rgba(143, 106, 0, 0.3)')
  })

  it('makes a line touching the focus centre hot: alpha x 2.1, width x 1.5, dashes marching, light running', () => {
    const l = link('code')
    const ctx = recorder()
    drawLine(ctx, l, 1, input({ focus: hot(l) }), 4000)
    const [line] = stroke(ctx)
    expect(line.strokeStyle).toBe('rgba(51, 102, 153, 0.882)')
    expect(line.lineWidth).toBeCloseTo(1.1 * 1.5 + 0.9 * 1.5)
    expect(line.lineDashOffset).toBe(-100)
    // three dots each way on a line that is not a way to follow
    expect(ctx.ops.filter((o) => o.name === 'arc')).toHaveLength(6)
  })

  it('stills the dashes and the light without motion', () => {
    const l = link('code')
    const ctx = recorder()
    drawLine(ctx, l, 1, input({ focus: hot(l), animate: false }), 4000)
    expect(stroke(ctx)[0].lineDashOffset).toBe(0)
    expect(ctx.ops.filter((o) => o.name === 'arc')).toHaveLength(0)
  })

  it('draws an arrowhead on a way to follow only, and its light only in its own direction', () => {
    const l = link('api')
    const plain = recorder()
    drawLine(plain, l, 1, input(), 0)
    expect(plain.ops.filter((o) => o.name === 'closePath')).toHaveLength(1)
    const lit = recorder()
    drawLine(lit, l, 1, input({ focus: hot(l) }), 0)
    expect(lit.ops.filter((o) => o.name === 'arc')).toHaveLength(3)
    const other = recorder()
    drawLine(other, link('code'), 1, input(), 0)
    expect(other.ops.filter((o) => o.name === 'closePath')).toHaveLength(0)
  })

  it('puts the arrowhead at 0.58 along the line, size (5 + w) / sqrt(max(k, 0.35))', () => {
    const ctx = recorder()
    drawLine(ctx, link('api'), 1, input(), 0)
    const tip = ctx.ops.filter((o) => o.name === 'moveTo')[1]
    const [x, y] = tip.args as number[]
    const w = 1.1 + 0.9
    // the point at 0.58 of the curve, then one arrow length along its direction
    const u = 0.42
    const t = 0.58
    const px = u * u * 0 + 2 * u * t * 50 + t * t * 100
    const py = 2 * u * t * 16
    expect(Math.hypot(x - px, y - py)).toBeCloseTo(5 + w)
  })

  it('draws a second head at 0.42, pointing back, on a line that runs both ways', () => {
    const ctx = recorder()
    drawLine(ctx, link('api', { twoWay: true }), 1, input(), 0)
    expect(ctx.ops.filter((o) => o.name === 'closePath')).toHaveLength(2)
    const [x, y] = ctx.ops.filter((o) => o.name === 'moveTo')[2].args as number[]
    const w = 1.1 + 0.9
    const u = 0.58
    const t = 0.42
    const px = 2 * u * t * 50 + t * t * 100
    const py = 2 * u * t * 16
    // one arrow length from the point at 0.42, against the line's direction: back toward the start
    expect(Math.hypot(x - px, y - py)).toBeCloseTo(5 + w)
    expect(x).toBeLessThan(px)
    const one = recorder()
    drawLine(one, link('api'), 1, input(), 0)
    expect(one.ops.filter((o) => o.name === 'closePath')).toHaveLength(1)
  })

  it('is calm (x 0.4) at the opening, with nothing in focus, whatever the part count, but not a line from the centre', () => {
    const calm = recorder()
    drawLine(calm, link('code'), 1, input({ focus: null }), 0)
    expect(stroke(calm)[0].strokeStyle).toBe('rgba(51, 102, 153, 0.168)')
    const area = recorder()
    const a = link('structure', { tree: true, source: node('m', 0, 'module') })
    drawLine(area, a, 1, input({ focus: null }), 0)
    expect(stroke(area)[0].strokeStyle).toBe('rgba(17, 34, 51, 0.128)')
    const centre = recorder()
    drawLine(
      centre,
      link('structure', { tree: true, source: node('r', 0, 'root') }),
      1,
      input({ focus: null }),
      0,
    )
    expect(stroke(centre)[0].strokeStyle).toBe('rgba(17, 34, 51, 0.5)')
  })

  it('lights a part’s own lines at full strength once it is in focus, as before', () => {
    const l = link('code')
    const lit = recorder()
    drawLine(lit, l, 1, input({ focus: hot(l), animate: false }), 0)
    expect(stroke(lit)[0].strokeStyle).toBe('rgba(51, 102, 153, 0.882)')
    const other = recorder()
    drawLine(
      other,
      link('code', { key: 'a|b|other' }),
      1,
      input({ focus: hot(l), animate: false }),
      0,
    )
    expect(stroke(other)[0].strokeStyle).not.toBe('rgba(51, 102, 153, 0.168)')
  })

  it('draws a line of the drill-down in the colour of what it opens, bent 0.05, by level', () => {
    const fromRoot = recorder()
    drawLine(
      fromRoot,
      link('structure', { tree: true, source: node('r', 0, 'root') }),
      1,
      input(),
      0,
    )
    expect(stroke(fromRoot)[0].lineWidth).toBeCloseTo(3.2)
    expect(fromRoot.ops.find((o) => o.name === 'quadraticCurveTo')?.args.slice(0, 2)).toEqual([
      50, 5,
    ])
    const fromDomain = recorder()
    drawLine(
      fromDomain,
      link('structure', { tree: true, source: node('m', 0, 'module') }),
      1,
      input(),
      0,
    )
    expect(stroke(fromDomain)[0].lineWidth).toBeCloseTo(2.1)
    expect(stroke(fromDomain)[0].strokeStyle).toBe('rgba(17, 34, 51, 0.32)')
  })

  it('draws with the dimmer end’s strength and the less grown end’s growth, and not at all while barely grown', () => {
    const dim = recorder()
    drawLine(dim, link('code'), 1, input({ dim: (id) => (id === 'b' ? 0.14 : 1) }), 0)
    expect(stroke(dim)[0].strokeStyle).toMatch(/^rgba\(51, 102, 153, 0\.0588/)
    const none = recorder()
    drawLine(none, link('code'), 1, input({ ap: (id) => (id === 'b' ? 0.01 : 1) }), 0)
    expect(none.ops).toHaveLength(0)
  })

  it('draws a traced path as a glow of 12 / sqrt(k) under a line of 2.6 / sqrt(k), light one way', () => {
    const l = link('code')
    const ctx = recorder()
    drawLine(
      ctx,
      l,
      4,
      input({ focus: { nodes: new Set(['a', 'b']), links: new Set([l.key]), traced: true } }),
      0,
    )
    const [glow, line] = stroke(ctx)
    expect(glow.lineWidth).toBeCloseTo(6)
    expect(glow.strokeStyle).toBe('rgba(143, 106, 0, 0.22)')
    expect(line.lineWidth).toBeCloseTo(1.3)
    expect(line.strokeStyle).toBe('rgba(143, 106, 0, 0.95)')
    expect(ctx.ops.find((o) => o.name === 'quadraticCurveTo')?.args.slice(0, 2)).toEqual([50, 10])
    expect(ctx.ops.filter((o) => o.name === 'arc')).toHaveLength(3)
  })
})
