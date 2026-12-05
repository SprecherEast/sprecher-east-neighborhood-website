import { describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { distanceToBox } from './labelPlace'
import { placeLabels } from './labelPlacing'
import { drawLabels } from './labels2d'
import type { Look } from './paint2d'
import { palette } from './paint2d.testkit'
import type { ViewNode } from './view'

const look: Look = { palette, areas: ['#336699'], focus: null, selected: 'G' }
const node = (id: string, level: ViewNode['level'], x: number, y: number): ViewNode =>
  ({
    id,
    label: id,
    level,
    kind: 'ui',
    x,
    y,
    radius: 10,
    tone: 0,
    collapsed: level === 'cluster',
  }) as ViewNode
const measure = (_n: unknown, size: number, t: string) => t.length * size * 0.6

/**
 * The open group G is picked, so each of its children's names must show. The room is a narrow strip: by the child
 * Own there is no place free of the area Other (not a child of G) just below it, so Own's name stands away with a
 * leader line. Its nearest free places are on either side of Own; one of them lies nearer Other than Own.
 */
describe('an open group’s child set away from its node, beside another area’s node', () => {
  const g = node('G', 'module', 0, 0)
  const own = node('Own', 'cluster', 200, 0)
  const other = node('Other', 'cluster', 203, 34)
  const nodes = [g, own, other]
  const input = {
    dim: () => 1,
    ap: () => 1,
    degree: () => 0,
    parentOf: (id: string) => (id === 'Own' ? g : undefined),
    room: { x0: 100, y0: -8, x1: 292, y1: 53 },
  }
  const placed = placeLabels(nodes, 1, look, input, measure)
  const mine = placed.find((p) => p.node.id === 'Own')

  it('still stands nearer its own node than that area’s', () => {
    if (!mine?.leader) throw new Error('Own is set away from its node with a leader line')
    const gap = (n: ViewNode) => distanceToBox(mine.box, n.x ?? 0, n.y ?? 0) - n.radius
    expect(gap(own)).toBeLessThan(gap(other))
  })

  it('draws its leader line in the name’s own tinted colour, not the text colour', () => {
    const ctx: ReturnType<typeof recorder> = recorder(
      (t) => t.length * 0.6 * parseFloat(String(ctx.font).split(' ')[1]),
    )
    drawLabels(ctx, nodes, 1, look, input)
    const stroke = ctx.ops.find(
      (o) => o.name === 'stroke' && o.strokeStyle !== undefined && o.globalAlpha < 1,
    )
    const name = ctx.ops.find((o) => o.name === 'fillText' && o.args[0] === 'Own')
    expect(stroke?.strokeStyle).toBe(name?.fillStyle)
    expect(name?.fillStyle).not.toBe(palette.foreground)
  })
})
