import { describe, expect, it } from 'vitest'

import {
  inset,
  LABEL_EDGE,
  LABEL_SIDE,
  labelPriority,
  labelRequired,
  placeLabels,
} from './labelPlan'
import type { ViewNode } from './view'

const node = (id: string, part: number, size = 1): ViewNode => ({
  id,
  part,
  level: part < 0 ? 'cluster' : 'part',
  module: 'site',
  collapsed: part < 0,
  cluster: 'k',
  group: 'k',
  label: id,
  kind: 'data',
  tone: 0,
  size,
  radius: 6,
})
const focus = { nodes: new Set(['a', 'b']), links: new Set<string>() }

describe('labelPriority', () => {
  it('names the selected part first, then the clusters, then the neighbours in focus', () => {
    const selected = labelPriority(node('a', 1), focus, 'a') ?? 0
    const neighbour = labelPriority(node('b', 2), focus, 'a') ?? 0
    const cluster = labelPriority(node('c:x', -1, 9), null, null) ?? 0
    expect(selected).toBeGreaterThan(cluster)
    expect(cluster).toBeGreaterThan(neighbour)
  })

  it('names the hub of a group in an open area at any zoom, below the areas', () => {
    const hub = labelPriority({ ...node('h', 4), hub: true }, null, null) ?? 0
    expect(hub).toBeGreaterThan(0)
    expect(labelPriority(node('c:x', -1), null, null) ?? 0).toBeGreaterThan(hub)
  })

  it('never names a faded node, and names the root and the domains above the areas', () => {
    expect(labelPriority(node('z', 3), focus, 'a')).toBeNull()
    const root = labelPriority({ ...node('root', -1), level: 'root' }, null, null) ?? 0
    const domain = labelPriority({ ...node('m:x', -1), level: 'module' }, null, null) ?? 0
    expect(root).toBeGreaterThan(domain)
    expect(domain).toBeGreaterThan(labelPriority(node('c:x', -1, 99), null, null) ?? 0)
    expect(labelPriority(node('p', 3), null, null)).not.toBeNull()
  })
})

describe('labelRequired', () => {
  it('requires the selected part and the lit neighbours, not the parts seen close up', () => {
    // an area's name is never forced over another: it gives way where there is no free spot, until the reader zooms
    expect(labelRequired(node('c:x', -1), null, null)).toBe(false)
    expect(labelRequired(node('a', 1), focus, 'a')).toBe(true)
    expect(labelRequired(node('b', 2), focus, 'p7')).toBe(true)
    // around a picked hub (the root, a domain, an area) the names of what it holds give way where there is no clear
    // place, so two of them are never forced against each other
    expect(labelRequired(node('b', 2), focus, 'c:x')).toBe(false)
    expect(labelRequired({ ...node('b', -1), level: 'cluster' }, focus, 'm:x')).toBe(false)
    expect(labelRequired({ ...node('b', -1), level: 'module' }, focus, 'root')).toBe(false)
    expect(labelRequired(node('p', 3), null, null)).toBe(false)
  })

  it('lets a domain’s name give way where it has no clear place, never forcing it against another name', () => {
    const domain = { ...node('m:x', -1), level: 'module' } as ViewNode
    expect(labelRequired(domain, null, null)).toBe(false)
    // the selected domain and the root are always named
    expect(labelRequired(domain, null, 'm:x')).toBe(true)
    expect(labelRequired({ ...node('root', -1), level: 'root' } as ViewNode, null, null)).toBe(true)
  })

  it('lets the other areas’ names give way while an area is open or a part is in focus', () => {
    expect(labelRequired(node('c:x', -1), focus, 'a')).toBe(false)
  })
})

describe('placeLabels', () => {
  const box = (x: number, y: number) => ({ x, y, w: 10, h: 4 })
  const spots = (...boxes: { x: number; y: number; w: number; h: number }[]) =>
    boxes.map((b) => ({ ...b, leader: false }))

  it('moves a name to its next spot when the first is taken, and keeps the more important first', () => {
    const placed = placeLabels(
      [
        { id: 'low', priority: 1, required: false, spots: spots(box(0, 0), box(0, 20)) },
        { id: 'high', priority: 9, required: false, spots: spots(box(5, 1)) },
      ],
      [],
    )
    expect(placed.get('high')).toMatchObject({ x: 5, y: 1 })
    expect(placed.get('low')).toMatchObject({ x: 0, y: 20 })
  })

  it('never puts an optional name over another node, only over its own', () => {
    const at = box(0, 0)
    const own = placeLabels(
      [{ id: 'a', priority: 1, required: false, spots: spots(at) }],
      [{ id: 'a', ...at }],
    )
    expect(own.has('a')).toBe(true)
    const other = placeLabels(
      [{ id: 'a', priority: 1, required: false, spots: spots(at) }],
      [{ id: 'b', ...at }],
    )
    expect(other.has('a')).toBe(false)
  })

  it('keeps a name on screen, moving it to a spot inside the edges', () => {
    const placed = placeLabels(
      [{ id: 'a', priority: 1, required: true, spots: spots(box(-8, 0), box(2, 0)) }],
      [],
      { x: 0, y: 0, w: 100, h: 100 },
    )
    expect(placed.get('a')).toMatchObject({ x: 2 })
  })

  it('sets an optional name only right beside its node, never out on a leader line', () => {
    const near = { ...box(0, 0), leader: false }
    const far = { ...box(0, 40), leader: true }
    const blocked = [{ id: 'b', ...box(0, 0) }]
    expect(
      placeLabels([{ id: 'a', priority: 1, required: false, spots: [near, far] }], blocked).has(
        'a',
      ),
    ).toBe(false)
    expect(
      placeLabels([{ id: 'a', priority: 1, required: true, spots: [near, far] }], blocked).get('a'),
    ).toMatchObject({ y: 40 })
  })

  it('keeps a clear gap, a name’s height, between two names on the same line, so they never read as one', () => {
    // a second name 4 units to the right of the first, on the same line: too close, so it takes its next spot
    const first = { x: 0, y: 0, w: 60, h: 10, leader: false }
    const close = { x: 64, y: 0, w: 60, h: 10, leader: false }
    const below = { x: 64, y: 30, w: 60, h: 10, leader: false }
    const placed = placeLabels(
      [
        { id: 'a', priority: 2, required: true, spots: [first] },
        { id: 'b', priority: 1, required: false, spots: [close, below] },
      ],
      [],
    )
    expect(placed.get('b')).toMatchObject({ y: 30 })
    // a name's height apart is clear enough
    const apart = { x: 71, y: 0, w: 60, h: 10, leader: false }
    const ok = placeLabels(
      [
        { id: 'a', priority: 2, required: true, spots: [first] },
        { id: 'b', priority: 1, required: false, spots: [apart] },
      ],
      [],
    )
    expect(ok.get('b')).toMatchObject({ x: 71 })
  })

  it('always shows a required name, where it covers least', () => {
    const placed = placeLabels(
      [{ id: 'a', priority: 1, required: true, spots: spots(box(0, 0), box(6, 0)) }],
      [{ id: 'b', ...box(0, 0) }],
    )
    expect(placed.get('a')).toMatchObject({ x: 6 })
  })

  it('keeps a name on the side it had while its first side stays taken, so names do not jump between frames', () => {
    const memory = new Map<string, number>()
    const free = [
      { id: 'a', priority: 1, required: false, spots: spots(box(0, 0), box(0, 20), box(0, 40)) },
    ]
    // the first two sides are taken in one frame, so the name moves to the third
    placeLabels(
      free,
      [
        { id: 'b', ...box(0, 0) },
        { id: 'c', ...box(0, 20) },
      ],
      undefined,
      memory,
    )
    expect(memory.get('a')).toBe(2)
    // the next frame the second side is free, the first still taken: the name stays where it was
    expect(
      placeLabels(free, [{ id: 'b', ...box(0, 0) }], undefined, memory).get('a'),
    ).toMatchObject({ y: 40 })
    // once its first side is free, the name goes back there, under its node
    expect(placeLabels(free, [], undefined, memory).get('a')).toMatchObject({ y: 0 })
  })

  it('still brings a name back beside its node once a side there is free, rather than keeping a leader line', () => {
    const memory = new Map([['a', 1]])
    const near = { ...box(0, 0), leader: false }
    const far = { ...box(0, 40), leader: true }
    const placed = placeLabels(
      [{ id: 'a', priority: 1, required: false, spots: [near, far] }],
      [],
      undefined,
      memory,
    )
    expect(placed.get('a')).toMatchObject({ y: 0 })
    expect(memory.get('a')).toBe(0)
  })

  it('keeps names a margin inside the edges of the screen', () => {
    const placed = placeLabels(
      [{ id: 'a', priority: 1, required: true, spots: spots(box(0, 95), box(0, 40)) }],
      [],
      inset({ x: 0, y: 0, w: 100, h: 100 }, LABEL_EDGE),
    )
    expect(placed.get('a')).toMatchObject({ y: 40 })
  })

  it('keeps names clear of the drawing’s faded sides, where they would look cut', () => {
    // the canvas fades out over its outer 28 px at the left and right (map.css)
    expect(LABEL_SIDE).toBeGreaterThanOrEqual(28)
    const room = inset({ x: 0, y: 0, w: 400, h: 300 }, LABEL_SIDE, LABEL_EDGE)
    expect(room).toEqual({
      x: LABEL_SIDE,
      y: LABEL_EDGE,
      w: 400 - 2 * LABEL_SIDE,
      h: 300 - 2 * LABEL_EDGE,
    })
  })

  it('counts a spot as free when it meets a node or the screen edge only within rounding', () => {
    const spot = { x: 59.68, y: -411.13, w: 56.6, h: 9.75, leader: false }
    // a node whose edge reaches a hair (1e-9) into the spot, as fractional graph units leave it
    const node = { id: 'n', x: 40, y: -420, w: 19.68 + 1e-9, h: 30 }
    const bounds = { x: 59.68 + 1e-9, y: -500, w: 300, h: 300 }
    const placed = placeLabels(
      [{ id: 'g', priority: 1, required: false, spots: [spot] }],
      [node],
      bounds,
    )
    expect(placed.has('g')).toBe(true)
  })
})
