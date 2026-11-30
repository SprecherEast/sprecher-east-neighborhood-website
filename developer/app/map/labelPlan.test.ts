import { describe, expect, it } from 'vitest'

import {
  inset,
  LABEL_EDGE,
  labelPriority,
  labelRequired,
  labelSpots,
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
  it('requires the areas, the selected part and the lit neighbours, not the parts seen close up', () => {
    expect(labelRequired(node('c:x', -1), null, null)).toBe(true)
    expect(labelRequired(node('a', 1), focus, 'a')).toBe(true)
    expect(labelRequired(node('b', 2), focus, 'p7')).toBe(true)
    // around a picked area of many parts, the parts' names give way; around a picked domain its areas are named
    expect(labelRequired(node('b', 2), focus, 'c:x')).toBe(false)
    expect(labelRequired({ ...node('b', -1), level: 'cluster' }, focus, 'm:x')).toBe(true)
    expect(labelRequired(node('p', 3), null, null)).toBe(false)
  })

  it('lets the other areas’ names give way while an area is open or a part is in focus', () => {
    expect(labelRequired(node('c:x', -1), null, null, true)).toBe(false)
    expect(labelRequired(node('c:x', -1), focus, 'a')).toBe(false)
  })
})

describe('labelSpots', () => {
  it('tries below, above, right and left, then the same further out with a leader line', () => {
    const spots = labelSpots(0, 0, 10, 20, 6, 2)
    const ring = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    expect(spots.map((s) => [Math.sign(s.y + s.h / 2), Math.sign(s.x + s.w / 2)])).toEqual([
      ...ring,
      ...ring,
      ...ring,
    ])
    expect(spots.slice(0, 4).every((s) => !s.leader)).toBe(true)
    expect(spots.slice(4).every((s) => s.leader)).toBe(true)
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

  it('lets a group’s name lie over nodes, but never over another name', () => {
    const at = box(0, 0)
    const over = placeLabels(
      [{ id: 'g', priority: 1, required: false, overNodes: true, spots: spots(at) }],
      [{ id: 'b', ...at }],
    )
    expect(over.has('g')).toBe(true)
    const names = placeLabels(
      [
        { id: 'a', priority: 2, required: false, spots: spots(at) },
        { id: 'g', priority: 1, required: false, overNodes: true, spots: spots(at) },
      ],
      [],
    )
    expect(names.has('g')).toBe(false)
  })

  it('keeps a name on screen, moving it to a spot inside the edges', () => {
    const placed = placeLabels(
      [{ id: 'a', priority: 1, required: true, spots: spots(box(-8, 0), box(2, 0)) }],
      [],
      { x: 0, y: 0, w: 100, h: 100 },
    )
    expect(placed.get('a')).toMatchObject({ x: 2 })
  })

  it('always shows a required name, where it covers least', () => {
    const placed = placeLabels(
      [{ id: 'a', priority: 1, required: true, spots: spots(box(0, 0), box(6, 0)) }],
      [{ id: 'b', ...box(0, 0) }],
    )
    expect(placed.get('a')).toMatchObject({ x: 6 })
  })

  it('keeps a name on the side it had while that side stays free, so names do not jump between frames', () => {
    const memory = new Map<string, number>()
    const free = [{ id: 'a', priority: 1, required: false, spots: spots(box(0, 0), box(0, 20)) }]
    // the first side is taken in one frame, so the name moves to the second
    placeLabels(free, [{ id: 'b', ...box(0, 0) }], undefined, memory)
    expect(memory.get('a')).toBe(1)
    // the next frame the first side is free again: the name stays where it was
    expect(placeLabels(free, [], undefined, memory).get('a')).toMatchObject({ y: 20 })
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
})
