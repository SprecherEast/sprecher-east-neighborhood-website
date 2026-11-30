import { describe, expect, it } from 'vitest'

import { chooseLabels, labelWanted, shorten } from './labels'

const box = (id: number, x: number, y: number, priority: number) => ({
  id,
  x,
  y,
  w: 60,
  h: 14,
  priority,
})

describe('chooseLabels', () => {
  const ids = (placed: { id: number }[]) => placed.map((p) => p.id).sort()

  it('keeps the more important of two labels that would overlap', () => {
    expect(ids(chooseLabels([box(1, 0, 0, 1), box(2, 30, 4, 5)]))).toEqual([2])
  })
  it('keeps labels that do not touch, in any order', () => {
    expect(ids(chooseLabels([box(1, 0, 0, 1), box(2, 100, 0, 1)]))).toEqual([1, 2])
  })
  it('always keeps a label that must show, even over another', () => {
    expect(ids(chooseLabels([box(1, 0, 0, 1), { ...box(2, 10, 2, 0), must: true }]))).toEqual([2])
  })
  it('never puts a label on a node or a count badge: it moves to the next free place, or is left out', () => {
    const node = { x: 0, y: 20, w: 30, h: 30 }
    const badge = { x: 100, y: 0, w: 20, h: 16 }
    const label = {
      ...box(1, 0, 22, 1),
      options: [
        { x: 100, y: 0 },
        { x: 0, y: 80 },
      ],
    }
    expect(chooseLabels([label], [node, badge])).toEqual([
      expect.objectContaining({ id: 1, x: 0, y: 80 }),
    ])
    const boxedIn = { ...box(2, 0, 22, 1), options: [{ x: 100, y: 0 }] }
    expect(chooseLabels([boxedIn], [node, badge])).toEqual([])
  })
  it('places a label that must show at its first free place, else where it was asked', () => {
    const node = { x: 0, y: 20, w: 30, h: 30 }
    const must = { ...box(1, 0, 22, 1), must: true, options: [{ x: 0, y: 80 }] }
    expect(chooseLabels([must], [node])[0]).toMatchObject({ x: 0, y: 80 })
    const stuck = { ...box(2, 0, 22, 1), must: true }
    expect(chooseLabels([stuck], [node])[0]).toMatchObject({ x: 0, y: 22 })
  })
})

describe('labelWanted', () => {
  it('shows the root and modules always, groups from a middle zoom, everything when close', () => {
    expect(labelWanted({ depth: 0, ring: true }, 0.1)).toBe(true)
    expect(labelWanted({ depth: 1, ring: true }, 0.1)).toBe(true)
    // a single part at the first level (an endpoint, say) is named only when close, like any other part
    expect(labelWanted({ depth: 1, ring: false }, 0.1)).toBe(false)
    expect(labelWanted({ depth: 1, ring: false }, 1.2)).toBe(true)
    expect(labelWanted({ depth: 3, ring: true }, 0.2)).toBe(false)
    expect(labelWanted({ depth: 3, ring: true }, 0.5)).toBe(true)
    expect(labelWanted({ depth: 3, ring: false }, 0.5)).toBe(false)
    expect(labelWanted({ depth: 3, ring: false }, 1.2)).toBe(true)
  })
})

describe('shorten', () => {
  it('cuts a long name with an ellipsis and leaves a short one', () => {
    expect(shorten('abc', 10)).toBe('abc')
    expect(shorten('abcdefghijklmnop', 8)).toBe('abcdefg…')
  })
})

describe('chooseLabels with nowhere free', () => {
  it('puts a label that must show where it covers the fewest things', () => {
    const a = { x: 0, y: 0, w: 60, h: 14 }
    const b = { x: 0, y: 40, w: 20, h: 14 }
    const c = { x: 40, y: 40, w: 20, h: 14 }
    const must = { ...box(1, 0, 0, 1), must: true, options: [{ x: 0, y: 40 }] }
    // its first place covers `a` fully; the second only touches `b` and `c`, but it covers two things, not one
    expect(chooseLabels([must], [a, b, c])[0]).toMatchObject({ x: 0, y: 0 })
    const fewer = { ...box(2, 0, 0, 1), must: true, options: [{ x: 100, y: 0 }] }
    expect(chooseLabels([fewer], [a, b, c, { x: 100, y: 0, w: 5, h: 5 }])[0]).toMatchObject({
      x: 0,
      y: 0,
    })
  })
})

describe('chooseLabels and a label’s own part', () => {
  it('lets a name sit on its own part, never on another', () => {
    const own = { x: 0, y: 0, w: 60, h: 60, owner: 1 }
    const other = { x: 0, y: 0, w: 60, h: 60, owner: 2 }
    expect(chooseLabels([box(1, 0, 20, 1)], [own])).toHaveLength(1)
    expect(chooseLabels([box(3, 0, 20, 1)], [other])).toHaveLength(0)
  })
})

describe('round obstacles', () => {
  it('lets a name pass the empty corner of a round part, but not its disc', () => {
    const disc = { x: 0, y: 0, w: 100, h: 100, round: true }
    // the corner of the square around the disc is empty: a name there is free
    expect(chooseLabels([{ ...box(1, 92, 92, 1), w: 20, h: 10 }], [disc])).toHaveLength(1)
    // over the disc itself it is not
    expect(chooseLabels([{ ...box(2, 40, 45, 1), w: 20, h: 10 }], [disc])).toHaveLength(0)
  })
})

describe('a fallback place', () => {
  it('is where a name that must show goes when none of its places is free', () => {
    const wall = { x: 0, y: 0, w: 300, h: 300 }
    const root = { ...box(1, 10, 10, 1), must: true, fallback: { x: 500, y: 500 } }
    expect(chooseLabels([root], [wall])[0]).toMatchObject({ x: 500, y: 500 })
  })
})
