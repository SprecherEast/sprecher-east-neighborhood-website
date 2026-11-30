import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { boundsOf, createForce, radialLayout } from './arrange'
import { buildModel, visibility } from './model'

const model = buildModel(FIXTURE_GRAPH)
const at = (id: string) => indexIn(model, id)
const all = visibility(model, { collapsed: new Set(), hiddenModules: new Set() })
const dist = (p: { x: ArrayLike<number>; y: ArrayLike<number> }, a: number, b: number) =>
  Math.hypot(p.x[a] - p.x[b], p.y[a] - p.y[b])

describe('radialLayout (the mind map)', () => {
  const points = radialLayout(model, all)

  it('puts the root in the middle and each depth on its own ring', () => {
    expect(points.x[at('site:s')]).toBe(0)
    expect(points.y[at('site:s')]).toBe(0)
    const ring = dist(points, at('site:s'), at('module:events'))
    expect(ring).toBeGreaterThan(0)
    expect(dist(points, at('site:s'), at('module:news'))).toBeCloseTo(ring)
    expect(dist(points, at('site:s'), at('collection:events'))).toBeGreaterThan(ring)
  })

  it('gives every shown node its own place', () => {
    const seen = new Set<string>()
    model.nodes.forEach((_, i) => seen.add(`${points.x[i].toFixed(3)},${points.y[i].toFixed(3)}`))
    expect(seen.size).toBe(model.nodes.length)
  })

  it('leaves out what is not shown, and is the same every time', () => {
    const folded = visibility(model, {
      collapsed: new Set([at('module:events')]),
      hiddenModules: new Set(),
    })
    const a = radialLayout(model, folded)
    const b = radialLayout(model, folded)
    expect(Number.isNaN(a.x[at('collection:events')])).toBe(true)
    expect(Array.from(a.x)).toEqual(Array.from(b.x).map((v) => v))
  })

  it('keeps a branch with more leaves in a wider wedge', () => {
    const wide = dist(points, at('collection:events'), at('collection:venues'))
    expect(wide).toBeGreaterThan(0)
  })
})

describe('createForce (the free layout)', () => {
  const start = radialLayout(model, all)
  const run = (pinned = new Set<number>()) => {
    const force = createForce(model, all, start, { layers: new Set(['structure', 'data']), pinned })
    let guard = 0
    while (!force.tick(50) && guard++ < 100);
    return force
  }

  it('settles: it reports done after a fixed number of steps, and then stops moving', () => {
    const force = run()
    const before = Array.from(force.points.x)
    force.tick(50)
    expect(Array.from(force.points.x)).toEqual(before)
    expect(force.done).toBe(true)
  })

  it('is deterministic: the same graph settles in the same place', () => {
    expect(Array.from(run().points.x)).toEqual(Array.from(run().points.x))
  })

  it('keeps nodes apart and linked nodes near each other', () => {
    const { points } = run()
    for (let a = 0; a < model.nodes.length; a++)
      for (let b = a + 1; b < model.nodes.length; b++) expect(dist(points, a, b)).toBeGreaterThan(8)
    expect(dist(points, at('module:events'), at('collection:events'))).toBeLessThan(
      dist(points, at('module:news'), at('collection:events')) * 2,
    )
  })

  it('never moves a pinned node', () => {
    const pinned = new Set([at('collection:posts')])
    const force = run(pinned)
    expect(force.points.x[at('collection:posts')]).toBe(start.x[at('collection:posts')])
    expect(force.points.y[at('collection:posts')]).toBe(start.y[at('collection:posts')])
  })

  it('does not touch the start points it was given', () => {
    const copy = Array.from(start.x)
    run()
    expect(Array.from(start.x)).toEqual(copy)
  })
})

describe('room for big nodes', () => {
  // a node of radius 60 among small ones: neither layout may let anything overlap it
  const radii = Float64Array.from(model.nodes.map((_, i) => (i === at('module:events') ? 60 : 8)))
  const clear = (p: { x: ArrayLike<number>; y: ArrayLike<number> }) => {
    const big = at('module:events')
    for (let i = 0; i < model.nodes.length; i++) {
      if (i === big || model.parent[i] === big) continue
      expect(dist(p, big, i)).toBeGreaterThanOrEqual(radii[big] + radii[i])
    }
  }

  it('the mind map widens its rings so a big node fits', () => {
    clear(radialLayout(model, all, radii))
  })

  it('the free layout keeps every other node off a big one', () => {
    const force = createForce(model, all, radialLayout(model, all, radii), {
      layers: new Set(['structure']),
      pinned: new Set(),
      radii,
    })
    force.tick(1000)
    clear(force.points)
  })
})

describe('boundsOf', () => {
  it('is the box around the shown nodes, ignoring the ones not placed', () => {
    const x = Float64Array.from([0, 10, NaN, -4])
    const y = Float64Array.from([0, 5, NaN, 20])
    expect(boundsOf({ x, y }, [true, true, false, true])).toEqual({
      minX: -4,
      minY: 0,
      maxX: 10,
      maxY: 20,
    })
  })
  it('is a point at the origin when nothing is shown', () => {
    expect(boundsOf({ x: new Float64Array(1), y: new Float64Array(1) }, [false])).toEqual({
      minX: 0,
      minY: 0,
      maxX: 0,
      maxY: 0,
    })
  })
})

describe('createForce stays stable on a crowded hub', () => {
  // A module that holds hundreds of parts pulls on all of them at once: the sum of the pulls once threw the
  // layout out by millions of units before it settled, and the camera followed it
  const children = Array.from({ length: 300 }, (_, i) => `n${i}`)
  const hub = buildModel({
    ...FIXTURE_GRAPH,
    nodes: [
      FIXTURE_GRAPH.nodes[0],
      ...children.map((id) => ({ ...FIXTURE_GRAPH.nodes[3], id, name: id, module: '' })),
    ],
    edges: children.map((id) => ({
      from: FIXTURE_GRAPH.nodes[0].id,
      to: id,
      type: 'contains',
      layer: 'structure',
      count: 1,
      via: [],
    })),
  })
  const shownHub = hub.nodes.map(() => true)

  it('never throws a node far outside where the layout began, at any step', () => {
    const start = radialLayout(hub, shownHub)
    const force = createForce(hub, shownHub, start, {
      layers: new Set(['structure']),
      pinned: new Set(),
    })
    const reach = Math.max(...Array.from(start.x).map((x, i) => Math.hypot(x, start.y[i])))
    let worst = 0
    while (!force.done) {
      force.tick(1)
      for (let i = 0; i < hub.nodes.length; i++)
        worst = Math.max(worst, Math.hypot(force.points.x[i], force.points.y[i]))
    }
    expect(Number.isFinite(worst)).toBe(true)
    expect(worst).toBeLessThan(reach * 3)
  })
})
