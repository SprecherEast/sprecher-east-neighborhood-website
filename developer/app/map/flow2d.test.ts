import { describe, expect, it } from 'vitest'

import { drawFlowingLink } from './flow2d'
import type { Palette } from './palette'
import { buildStyles, NODE_TOKENS } from './style'
import type { ViewLink, ViewNode } from './view'

describe('drawFlowingLink', () => {
  const calls: Record<string, unknown> = {}
  const ctx = new Proxy(calls, {
    get: (t, key) => (key in t ? t[key as string] : () => undefined),
    set: (t, key, value) => {
      t[key as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  const node = (id: string, x: number) => ({ id, x, y: 0 }) as ViewNode
  const link = {
    key: 'a|b|docs',
    source: node('a', 0),
    target: node('b', 100),
    layer: 'docs',
    count: 1,
  } as ViewLink
  const input = {
    palette: {
      tokens: Object.fromEntries(NODE_TOKENS.map((t) => [t, '#336699'])),
    } as unknown as Palette,
    styles: buildStyles(['docs']),
    focus: { nodes: new Set(['a', 'b']), links: new Set([link.key]) },
    particles: true,
  }

  it('draws the line with its stripe, its dashes moved further along the later it is', () => {
    let dash: number[] = []
    ;(calls as Record<string, unknown>).setLineDash = (d: number[]) => {
      if (d.length) dash = d
    }
    const offsets: number[] = []
    ;(calls as Record<string, unknown>).stroke = () => offsets.push(ctx.lineDashOffset)
    drawFlowingLink(ctx, link, 2, input, 1000)
    drawFlowingLink(ctx, link, 2, input, 2000)
    expect(dash.length).toBeGreaterThan(0)
    expect(offsets[1]).toBeLessThan(offsets[0])
  })
})
