import { describe, expect, it } from 'vitest'

import {
  Entrance,
  easeOutBack,
  easeOutCubic,
  flyAt,
  FLY_MS,
  GROW_MS,
  STAGGER_MS,
  JITTER_MS,
} from './entrance'

const node = (id: string, level: 'root' | 'module' | 'cluster' | 'part') => ({ id, level })
const none = () => 0

describe('the easings', () => {
  it('ease out back starts at nothing, overshoots a little and ends at full size', () => {
    expect(easeOutBack(0)).toBeCloseTo(0)
    expect(easeOutBack(1)).toBeCloseTo(1)
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => easeOutBack(i / 100)))
    expect(peak).toBeGreaterThan(1.03)
    expect(peak).toBeLessThan(1.15)
  })

  it('ease out cubic rises fast and settles', () => {
    expect(easeOutCubic(0)).toBe(0)
    expect(easeOutCubic(1)).toBe(1)
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.8)
  })
})

describe('Entrance', () => {
  const tree = [
    node('root', 'root'),
    node('m:a', 'module'),
    node('c:x', 'cluster'),
    node('p1', 'part'),
  ]

  it('grows the parts ring by ring, the centre first, each from nothing to full size', () => {
    const e = new Entrance(true, none)
    e.observe(tree, 0)
    expect(e.scale('root', 0)).toBeCloseTo(0)
    // a quarter of the way into the centre's growth, the next ring has not begun
    expect(e.scale('root', GROW_MS / 4)).toBeGreaterThan(0.3)
    expect(e.scale('m:a', GROW_MS / 4)).toBe(0)
    expect(e.scale('m:a', STAGGER_MS)).toBeCloseTo(0)
    expect(e.scale('c:x', 2 * STAGGER_MS)).toBeCloseTo(0)
    expect(e.scale('p1', 3 * STAGGER_MS - 1)).toBe(0)
    for (const n of tree) expect(e.scale(n.id, 3 * STAGGER_MS + GROW_MS)).toBe(1)
  })

  it('staggers a little by chance, never so far as to change the order of the rings', () => {
    const e = new Entrance(true, () => 0.999)
    e.observe(tree, 0)
    expect(e.scale('root', JITTER_MS * 0.999 + GROW_MS)).toBe(1)
    expect(JITTER_MS).toBeLessThan(STAGGER_MS)
  })

  it('grows a part opened later from its parent at once, with no ring delay', () => {
    const e = new Entrance(true, none)
    e.observe(tree, 0)
    e.observe([...tree, node('p2', 'part')], 5000)
    expect(e.scale('p2', 5000)).toBeCloseTo(0)
    expect(e.scale('p2', 5000 + GROW_MS)).toBe(1)
    // what was there before is not grown again
    expect(e.scale('p1', 5000)).toBe(1)
  })

  it('grows a part again that went away and came back, as one opened later', () => {
    const e = new Entrance(true, none)
    e.observe(tree, 0)
    e.observe(tree.slice(0, 3), 4000)
    e.observe(tree, 6000)
    expect(e.scale('p1', 6000)).toBeCloseTo(0)
    expect(e.scale('p1', 6000 + GROW_MS)).toBe(1)
  })

  it('begins the first drawing again from a later time when asked, ring by ring', () => {
    const e = new Entrance(true, none)
    e.observe(tree, 0)
    e.restart(tree, 1000)
    expect(e.scale('root', 1000)).toBeCloseTo(0)
    expect(e.scale('c:x', 1000 + STAGGER_MS)).toBe(0)
    expect(e.scale('c:x', 1000 + 2 * STAGGER_MS + GROW_MS)).toBe(1)
  })

  it('does not walk the same list again: what it holds has been seen', () => {
    const e = new Entrance(true, none)
    const list = [...tree]
    e.observe(list, 0)
    list.push(node('p9', 'part'))
    // the same array, changed in place, is not looked at again; a new array is
    e.observe(list, 100)
    expect(e.scale('p9', 100)).toBe(1)
    e.observe([...list], 200)
    expect(e.scale('p9', 200)).toBeCloseTo(0)
  })

  it('is full size at once with reduced motion', () => {
    const e = new Entrance(false, none)
    e.observe(tree, 0)
    for (const n of tree) expect(e.scale(n.id, 0)).toBe(1)
    expect(e.growing(0)).toBe(false)
  })

  it('says whether anything is still growing', () => {
    const e = new Entrance(true, none)
    e.observe(tree, 0)
    expect(e.growing(10)).toBe(true)
    expect(e.growing(3 * STAGGER_MS + GROW_MS + 1)).toBe(false)
  })
})

describe('flyAt', () => {
  const from = { k: 0.1, x: 0, y: 0 }
  const to = { k: 1.2, x: 100, y: -40 }

  it('starts far out and ends on the fitted view, easing out', () => {
    expect(flyAt(from, to, 0)).toEqual(from)
    const end = flyAt(from, to, FLY_MS)
    expect(end.k).toBeCloseTo(to.k)
    expect(end.x).toBeCloseTo(to.x)
    expect(end.y).toBeCloseTo(to.y)
    // the zoom runs ahead of a straight line: most of the move is made early
    expect(Math.log(flyAt(from, to, FLY_MS / 2).k / from.k)).toBeGreaterThan(
      0.8 * Math.log(to.k / from.k),
    )
  })

  it('never goes past the end', () => {
    expect(flyAt(from, to, FLY_MS * 3).k).toBeCloseTo(to.k)
  })

  it('takes about a second and a half', () => {
    expect(FLY_MS).toBe(1500)
  })
})
