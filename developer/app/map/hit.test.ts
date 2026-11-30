import { describe, expect, it } from 'vitest'

import { nodeAtPoint, neighbourInDirection } from './hit'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'

const model = buildModel(FIXTURE_GRAPH)
const at = (id: string) => indexIn(model, id)
const n = model.nodes.length
const x = new Float64Array(n)
const y = new Float64Array(n)
x[at('collection:events')] = 100
y[at('collection:events')] = 100
x[at('collection:venues')] = 200
y[at('collection:venues')] = 100
x[at('collection:posts')] = 100
y[at('collection:posts')] = 0
x[at('module:events')] = 0
y[at('module:events')] = 100
const shown = model.nodes.map(() => true)
const radius = () => 20 // pixels on the screen

describe('nodeAtPoint', () => {
  const cam = { tx: 10, ty: 10, k: 2 }
  it('finds the node under a screen point, using the camera', () => {
    expect(nodeAtPoint(model, shown, { x, y }, cam, radius, 210, 210)).toBe(at('collection:events'))
  })
  it('allows a little slop so a thin node is easy to hit on touch', () => {
    expect(nodeAtPoint(model, shown, { x, y }, cam, radius, 210 + 28, 210, 8)).toBe(
      at('collection:events'),
    )
    expect(nodeAtPoint(model, shown, { x, y }, cam, radius, 210 + 40, 210, 4)).toBe(-1)
  })
  it('skips nodes that are not shown and takes the nearest of two', () => {
    const hidden = shown.map((s, i) => (i === at('collection:events') ? false : s))
    expect(nodeAtPoint(model, hidden, { x, y }, cam, radius, 210, 210)).not.toBe(
      at('collection:events'),
    )
  })
})

describe('neighbourInDirection', () => {
  it('picks the linked node that lies most nearly the way the arrow points', () => {
    const from = at('collection:events')
    const connected = [at('collection:venues'), at('collection:posts'), at('module:events')]
    expect(neighbourInDirection({ x, y }, from, connected, 1, 0)).toBe(at('collection:venues'))
    expect(neighbourInDirection({ x, y }, from, connected, 0, -1)).toBe(at('collection:posts'))
    expect(neighbourInDirection({ x, y }, from, connected, -1, 0)).toBe(at('module:events'))
  })
  it('stays put when nothing lies that way', () => {
    expect(
      neighbourInDirection({ x, y }, at('collection:events'), [at('collection:venues')], -1, 0),
    ).toBe(-1)
  })
})
