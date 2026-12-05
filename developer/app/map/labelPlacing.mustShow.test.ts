import { describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { placeLabels } from './labelPlacing'
import { drawLabels } from './labels2d'
import type { Look } from './paint2d'
import { palette } from './paint2d.testkit'
import type { ViewNode } from './view'

const look = (over: Partial<Look> = {}): Look => ({
  palette,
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

describe('the names that must show', () => {
  const measure = (_n: unknown, size: number, t: string) => t.length * size * 0.6
  it('names every group even where no place by its node is free, away from it with a leader line', () => {
    // a crowd of groups round A, each name placed first, leaves A no place near its own node
    const a = node('A', 'module', 0, { y: 0, label: 'Alpha' })
    const crowd = [-60, 0, 60].flatMap((x) =>
      [-36, 36].map((y) => node(`C${x}${y}`, 'module', x, { y, label: 'Crowded name' })),
    )
    const crowdSides = [-70, 70].map((x) => node(`S${x}`, 'module', x, { y: 0, label: 'Side' }))
    const all = [...crowd, ...crowdSides, a]
    const placed = placeLabels(
      all,
      1,
      look(),
      { ...input, room: { x0: -300, y0: -200, x1: 300, y1: 200 } },
      measure,
    )
    const names = new Set(placed.map((p) => p.node.id))
    for (const n of all) expect(names.has(n.id), n.id).toBe(true)
    const alpha = placed.find((p) => p.node.id === 'A')
    expect(alpha?.leader).toBeDefined()
    // the line leads from A's edge to its name, a hairline in the name's colour drawn before the name
    // measured as placed above: a group's name is 15 px, 0.6 of that a letter
    const ctx = recorder((t) => t.length * 9)
    drawLabels(ctx, all, 1, look(), { ...input, room: { x0: -300, y0: -200, x1: 300, y1: 200 } })
    const stroke = ctx.ops.findIndex((o) => o.name === 'stroke')
    const name = ctx.ops.findIndex((o) => o.name === 'fillText' && o.args[0] === 'Alpha')
    expect(stroke).toBeGreaterThanOrEqual(0)
    expect(stroke).toBeLessThan(name)
    expect(ctx.ops[stroke].lineWidth).toBeCloseTo(1)
    expect(ctx.ops[stroke].strokeStyle).toBe(ctx.ops[name].fillStyle)
  })

  it('names each child of the open group picked, at a zoom too far out for an area’s name', () => {
    const g = node('G', 'module', 0, { y: 0, label: 'Group' })
    const c1 = node('C1', 'cluster', -300, { y: 200, collapsed: true, label: 'First area' })
    const c2 = node('C2', 'cluster', 300, { y: 200, collapsed: true, label: 'Second area' })
    const parentOf = (id: string) => (id === 'G' ? undefined : g)
    const k = 0.25
    const seen = (selected: string | null) =>
      new Set(
        placeLabels([g, c1, c2], k, look({ selected }), { ...input, parentOf }, measure).map(
          (p) => p.node.id,
        ),
      )
    expect(seen(null).has('C1')).toBe(false)
    expect([...seen('G')].sort()).toEqual(['C1', 'C2', 'G'])
  })
})
