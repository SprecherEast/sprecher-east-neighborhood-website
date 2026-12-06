import { describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { placeLabels } from './labelPlacing'
import { LEADER } from './labelSpec'
import { drawLabels, parentsOf } from './labels2d'
import { look, measure, PHONES, phoneOpening } from './labels2d.phone.testkit'
import { settledOpening } from './openingSettled.testkit'

/** A layout settled on a 320 phone where one group's name has no free place by its node. */
describe('a group name set away from its node on a 320 phone', () => {
  const opening = settledOpening(71271)
  const [, drawing, overlays] = PHONES[0]
  const { view, room } = phoneOpening(opening.nodes, drawing, overlays)
  const input = {
    dim: () => 1,
    ap: () => 1,
    degree: () => 1,
    parentOf: parentsOf(opening.nodes, opening.links),
    room,
  }

  it('is drawn with a faint hairline from its node, in the name’s colour, before the name', () => {
    const placed = placeLabels(opening.nodes, view.k, look as never, input, measure)
    const away = placed.find((p) => p.leader)
    if (!away?.leader) throw new Error('this layout sets a name away from its node')
    // measured as the placing above measures: 0.58 of the font's size a letter
    const ctx: ReturnType<typeof recorder> = recorder(
      (t) => t.length * 0.58 * parseFloat(String(ctx.font).split(' ')[1]),
    )
    drawLabels(ctx, opening.nodes, view.k, look as never, input)
    const stroke = ctx.ops.findIndex((o) => o.name === 'stroke')
    const name = ctx.ops.findIndex((o) => o.name === 'fillText' && o.args[0] === away.lines[0])
    expect(stroke).toBeGreaterThanOrEqual(0)
    expect(stroke).toBeLessThan(name)
    // the line runs from the node's edge to the name
    const moveTo = ctx.ops
      .slice(0, stroke)
      .filter((o) => o.name === 'moveTo')
      .at(-1)
    const lineTo = ctx.ops
      .slice(0, stroke)
      .filter((o) => o.name === 'lineTo')
      .at(-1)
    expect(moveTo?.args).toEqual([away.leader.x0, away.leader.y0])
    expect(lineTo?.args).toEqual([away.leader.x1, away.leader.y1])
    expect(ctx.ops[stroke].lineWidth).toBeCloseTo(LEADER.width / view.k)
    expect(ctx.ops[stroke].strokeStyle).toBe(ctx.ops[name].fillStyle)
    expect(ctx.ops[stroke].globalAlpha).toBeCloseTo(LEADER.alpha)
  })
})

describe('the retries on a 320 phone', () => {
  it('keep every group name level and shown, setting away at most the two with no level place by their node', () => {
    // names are never tilted (the owner's rule, 2026-12-06 on #1753): on this layout two group names have no level
    // place by their node, so the kept try leads to those two and no more (the score itself: `labelAway.test.ts`)
    const opening = settledOpening(47514)
    const [, drawing, overlays] = PHONES[0]
    const { view, room } = phoneOpening(opening.nodes, drawing, overlays)
    const placed = placeLabels(
      opening.nodes,
      view.k,
      look as never,
      {
        dim: () => 1,
        ap: () => 1,
        degree: () => 1,
        parentOf: parentsOf(opening.nodes, opening.links),
        room,
      },
      measure,
    )
    expect(placed.filter((p) => p.node.level === 'module')).toHaveLength(8)
    for (const p of placed) expect(p.box.angle, p.text).toBe(0)
    expect(placed.filter((p) => p.leader).length).toBeLessThanOrEqual(2)
  })
})
