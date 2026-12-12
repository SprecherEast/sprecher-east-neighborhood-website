import { describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { drawNode, nodeColour, type Look } from './paint2d'
import { area, palette } from './paint2d.testkit'
import type { ViewNode } from './view'

const pal = {
  ...palette,
  card: '#1a1f24',
  warning: '#d9a400',
  tokens: { 'chart-5': '#8f6a00', 'chart-6': '#b4457e' },
} as unknown as typeof palette
const look = (over: Partial<Look> = {}): Look => ({
  palette: pal,
  areas: ['#336699'],
  focus: null,
  selected: null,
  ...over,
})
const node = (over: Partial<ViewNode>): ViewNode =>
  ({ ...area, collapsed: false, size: 7, radius: 10, x: 100, y: 50, ...over }) as ViewNode
const arcs = (ctx: ReturnType<typeof recorder>) => ctx.ops.filter((o) => o.name === 'arc')

describe('drawNode: a domain and an area', () => {
  it('fills with its colour at 0.24 and strokes it 3 wide, dashed [4,3] while closed, with a dot of 0.38r', () => {
    const ctx = recorder()
    drawNode(ctx, node({ level: 'module', collapsed: true }), 1, look())
    const fill = ctx.ops.find(
      (o) => o.name === 'fill' && o.fillStyle === 'rgba(51, 102, 153, 0.24)',
    )
    expect(fill).toBeTruthy()
    const stroke = ctx.ops.find((o) => o.name === 'stroke' && o.lineWidth === 3)
    expect(stroke?.strokeStyle).toBe('#336699')
    expect(stroke?.lineDash).toEqual([4, 3])
    expect(arcs(ctx).some((o) => o.args[2] === 3.8)).toBe(true)
  })

  it('has an area filled at 0.16, stroked 2.2 wide and solid while open', () => {
    const ctx = recorder()
    drawNode(ctx, node({ level: 'cluster' }), 1, look())
    expect(ctx.ops.some((o) => o.fillStyle === 'rgba(51, 102, 153, 0.16)')).toBe(true)
    const stroke = ctx.ops.find((o) => o.name === 'stroke' && o.lineWidth === 2.2)
    expect(stroke?.lineDash).toEqual([])
  })
})

describe('drawNode: the centre and the parts', () => {
  it('lights a part from the upper left: a gradient from (-0.35r, -0.4r), 0.1r in, to r, lightened 55%', () => {
    const ctx = recorder()
    drawNode(ctx, node({ level: 'part', kind: 'ui' }), 1, look())
    const body = ctx.gradients[0]
    expect(body.args).toEqual([100 - 3.5, 50 - 4, 1, 100, 50, 10])
    expect(body.stops[1]).toEqual([1, '#336699'])
    expect(body.stops[0][1]).toBe('#a3bad1')
  })

  it('gives the centre the theme’s light inside its green, and a 2 px rim of the light at 0.7', () => {
    const ctx = recorder()
    drawNode(ctx, node({ level: 'root', kind: 'area', radius: 30 }), 1, look())
    expect(nodeColour(node({ level: 'root' }), look())).toBe('#22aa66')
    const body = ctx.gradients.find((g) => g.args[5] === 30 && g.stops[0][1] === '#ffffff')
    expect(body?.stops[1][1]).toBe('#22aa66')
    const rim = ctx.ops.find((o) => o.name === 'stroke' && o.lineWidth === 2)
    expect(rim?.strokeStyle).toBe('rgba(255, 255, 255, 0.7)')
  })

  it('rims a note 1.5 wide at 0.6, and no other part', () => {
    const note = recorder()
    drawNode(note, node({ level: 'part', kind: 'doc' }), 1, look())
    expect(note.ops.find((o) => o.name === 'stroke')?.lineWidth).toBe(1.5)
    const plain = recorder()
    drawNode(plain, node({ level: 'part', kind: 'ui' }), 1, look())
    expect(plain.ops.some((o) => o.name === 'stroke')).toBe(false)
  })

  it('draws a table as a rounded square, half 0.95r, its corner 0.3 of that', () => {
    const ctx = recorder()
    drawNode(ctx, node({ level: 'part', kind: 'data', type: 'collection' }), 1, look())
    const square = ctx.ops.find((o) => o.name === 'roundRect')
    expect(square?.args).toEqual([100 - 9.5, 50 - 9.5, 19, 19, 0.3 * 9.5])
  })

  it('draws an endpoint as a hexagon of radius 1.1r, and a check as a triangle', () => {
    const hex = recorder()
    drawNode(hex, node({ level: 'part', kind: 'api', type: 'endpoint' }), 1, look())
    expect(hex.ops.filter((o) => o.name === 'lineTo')).toHaveLength(5)
    const tri = recorder()
    drawNode(tri, node({ level: 'part', kind: 'rule', type: 'check' }), 1, look())
    expect(tri.ops.filter((o) => o.name === 'lineTo')).toHaveLength(2)
    expect(tri.ops.find((o) => o.name === 'moveTo')?.args[1]).toBeCloseTo(50 - 13.5)
  })
})

describe('drawNode: the glow', () => {
  const glowOf = (ctx: ReturnType<typeof recorder>) =>
    ctx.gradients.find((g) => g.args[0] === 100 && g.args[2] !== 0 && g.args[5] > g.args[2] * 2)

  it('rings the centre r * 3.2 out with the map’s softer green, and a domain r * 2.5 out', () => {
    const centre = recorder()
    drawNode(centre, node({ level: 'root', radius: 10 }), 1, look(), { now: 0, animate: false })
    expect(glowOf(centre)?.args.slice(2)).toEqual([6, 100, 50, 32])
    expect(glowOf(centre)?.stops[0][1]).toBe('rgba(34, 170, 102, 0.16)')
    const domain = recorder()
    drawNode(domain, node({ level: 'module', radius: 10 }), 1, look(), { now: 0, animate: false })
    expect(glowOf(domain)?.args[5]).toBe(25)
    expect(glowOf(domain)?.stops[0][1]).toBe('rgba(51, 102, 153, 0.28)')
  })

  it('is stronger on the selected part: 0.45 for a colour, 0.3 for the green', () => {
    const part = recorder()
    drawNode(part, node({ id: 'p1', level: 'part', kind: 'ui' }), 1, look({ selected: 'p1' }))
    expect(glowOf(part)?.stops[0][1]).toBe('rgba(51, 102, 153, 0.45)')
    const centre = recorder()
    drawNode(centre, node({ id: 'r', level: 'root' }), 1, look({ selected: 'r' }))
    expect(glowOf(centre)?.stops[0][1]).toBe('rgba(34, 170, 102, 0.3)')
  })

  it('glows the parts of a traced path, and no other part', () => {
    const traced = { nodes: new Set(['p1']), links: new Set<string>(), traced: true }
    const on = recorder()
    drawNode(on, node({ id: 'p1', level: 'part' }), 1, look({ focus: traced }))
    expect(glowOf(on)).toBeTruthy()
    const off = recorder()
    drawNode(off, node({ id: 'p2', level: 'part' }), 1, look())
    expect(glowOf(off)).toBeUndefined()
  })

  it('breathes by 8% of its radius with motion, and stands still without', () => {
    const quarter = 900 * (Math.PI / 2)
    const moving = recorder()
    drawNode(moving, node({ level: 'module', radius: 10, x: 0 }), 1, look(), {
      now: quarter,
      animate: true,
    })
    expect(moving.gradients.some((g) => Math.abs(g.args[5] - 27) < 1e-9)).toBe(true)
    const still = recorder()
    drawNode(still, node({ level: 'module', radius: 10, x: 0 }), 1, look(), {
      now: quarter,
      animate: false,
    })
    expect(still.gradients.some((g) => Math.abs(g.args[5] - 25) < 1e-9)).toBe(true)
  })
})

describe('drawNode: the marks', () => {
  it('badges a closed group at its upper right: a disc of the panel, 1.2 in its colour, the count', () => {
    const ctx = recorder()
    drawNode(ctx, node({ level: 'cluster', collapsed: true, size: 240 }), 1, look())
    const disc = arcs(ctx).find((o) => o.args[2] === 8)
    expect(disc?.args.slice(0, 2)).toEqual([107.8, 42.2])
    const text = ctx.ops.find((o) => o.name === 'fillText')
    expect(text?.args[0]).toBe('99')
    expect(text?.font).toBe('600 8.4px sans-serif')
    expect(ctx.ops.some((o) => o.name === 'stroke' && o.lineWidth === 1.2)).toBe(true)
  })

  it('leaves the centre, an open group and a part without a badge', () => {
    for (const over of [
      { level: 'root' as const },
      { level: 'cluster' as const },
      { level: 'part' as const },
    ]) {
      const ctx = recorder()
      drawNode(
        ctx,
        node({ ...over, collapsed: over.level !== 'cluster' && over.level !== 'part' }),
        1,
        look(),
      )
      expect(ctx.ops.some((o) => o.name === 'fillText')).toBe(false)
    }
  })

  it('marks watch-outs with a warning dot only once zoomed in, and a pin with a dot of 2 under it', () => {
    const part = node({ level: 'part', kind: 'ui', warns: true, fx: 100, fy: 50 })
    const far = recorder()
    drawNode(far, part, 0.5, look())
    expect(arcs(far).some((o) => o.args[1] === 50 - 7.5)).toBe(false)
    const near = recorder()
    drawNode(near, part, 1, look())
    const dot = arcs(near).find((o) => o.args[1] === 50 - 7.5)
    expect(dot?.args[2]).toBe(3.2)
    expect(near.ops.find((o) => o.name === 'fill' && o.fillStyle === '#d9a400')).toBeTruthy()
    const pin = arcs(near).find((o) => o.args[2] === 2)
    expect(pin?.args[1]).toBe(50 + 10 + 3.5)
  })

  it('does not count the null pin the graph library writes', () => {
    const ctx = recorder()
    drawNode(
      ctx,
      node({ level: 'part', fx: null, fy: null } as unknown as Partial<ViewNode>),
      1,
      look(),
    )
    expect(arcs(ctx).some((o) => o.args[2] === 2)).toBe(false)
  })

  it('rings the selected part at r + 6, 1.6 / sqrt(k) wide, dashed [5,4], its dashes turning', () => {
    const ctx = recorder()
    drawNode(ctx, node({ id: 'p1', level: 'part' }), 4, look({ selected: 'p1' }), {
      now: 700,
      animate: true,
    })
    const ring = ctx.ops.find((o) => o.name === 'stroke' && o.lineDash.length === 2)
    expect(ring?.lineWidth).toBeCloseTo(0.8)
    expect(ring?.lineDash).toEqual([5, 4])
    expect(ring?.lineDashOffset).toBe(-20)
    expect(arcs(ctx).some((o) => o.args[2] === 16)).toBe(true)
    expect(ring?.strokeStyle).toBe('#111111')
  })

  it('rings a hovered part fainter', () => {
    const ctx = recorder()
    drawNode(ctx, node({ id: 'p1', level: 'part' }), 1, look({ hovered: 'p1' }))
    const ring = ctx.ops.find((o) => o.name === 'stroke' && o.lineDash.length === 2)
    expect(ring?.strokeStyle).toBe('rgba(17, 17, 17, 0.6)')
  })

  it('numbers a workflow step in its middle, and rings one that needs the reader', () => {
    const ctx = recorder()
    drawNode(ctx, node({ level: 'part', step: { number: 3, needsInput: true } }), 1, look())
    const text = ctx.ops.find((o) => o.name === 'fillText')
    expect(text?.args).toEqual(['3', 100, 50])
    expect(text?.font).toBe('700 9.5px sans-serif')
    expect(arcs(ctx).some((o) => o.args[2] === 12.5)).toBe(true)
  })
})

describe('drawNode: appearing and dimming', () => {
  it('draws at dim * min(1, ap * 1.4) of its strength, and at grow of its size', () => {
    const ctx = recorder()
    drawNode(ctx, node({ level: 'cluster' }), 1, look(), {
      now: 0,
      animate: false,
      dim: 0.5,
      ap: 0.5,
      grow: 0.5,
    })
    expect(ctx.ops.find((o) => o.name === 'fill')?.globalAlpha).toBeCloseTo(0.35)
    expect(arcs(ctx)[0].args[2]).toBe(5)
    const full = recorder()
    drawNode(full, node({ level: 'cluster' }), 1, look(), {
      now: 0,
      animate: false,
      dim: 0.14,
      ap: 1,
      grow: 1,
    })
    expect(full.ops.find((o) => o.name === 'fill')?.globalAlpha).toBe(0.14)
  })

  it('draws nothing before a part has begun to appear', () => {
    const ctx = recorder()
    drawNode(ctx, node({}), 1, look(), { now: 0, animate: false, ap: 0, grow: 0 })
    expect(ctx.ops).toHaveLength(0)
  })

  it('puts the strength back to 1 after it, so the next thing drawn is not dimmed', () => {
    const ctx = recorder()
    drawNode(ctx, node({}), 1, look(), { now: 0, animate: false, dim: 0.3 })
    expect(ctx.globalAlpha).toBe(1)
  })
})
