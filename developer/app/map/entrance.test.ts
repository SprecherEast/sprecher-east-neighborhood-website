import { describe, expect, it } from 'vitest'

import {
  Entrance,
  easeOutBack,
  easeInOutCubic,
  OPENING_DELAY_MS,
  LATER_JITTER_MS,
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

  it('matches the agreed spec: the overshoot formula and the cubic in-out of every camera move', () => {
    for (const t of [0, 0.25, 0.5, 0.9, 1])
      expect(easeOutBack(t)).toBeCloseTo(1 + 2.5 * (t - 1) ** 3 + 1.5 * (t - 1) ** 2, 12)
    expect(easeInOutCubic(0.25)).toBeCloseTo(4 * 0.25 ** 3)
    expect(easeInOutCubic(0.75)).toBeCloseTo(1 - (-1.5 + 2) ** 3 / 2)
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5)
  })
})

describe('Entrance', () => {
  const tree = [
    node('root', 'root'),
    node('m:a', 'module'),
    node('c:x', 'cluster'),
    node('p1', 'part'),
  ]

  it('starts each part at 150 ms plus 220 ms a ring deeper, and grows it over 520 ms', () => {
    const e = new Entrance(true, none)
    e.observe(tree, 0)
    expect(GROW_MS).toBe(520)
    expect([OPENING_DELAY_MS, STAGGER_MS]).toEqual([150, 220])
    const start = (depth: number) => OPENING_DELAY_MS + depth * STAGGER_MS
    tree.forEach((n, depth) => {
      expect(e.scale(n.id, start(depth) - 1)).toBe(0)
      expect(e.scale(n.id, start(depth) + GROW_MS / 2)).toBeCloseTo(easeOutBack(0.5))
      expect(e.scale(n.id, start(depth) + GROW_MS)).toBe(1)
    })
  })

  it('puts a part off by up to 160 ms by chance in the opening, 90 ms when opened later', () => {
    const e = new Entrance(true, () => 1)
    e.observe(tree, 0)
    expect(JITTER_MS).toBe(160)
    expect(e.scale('root', OPENING_DELAY_MS + JITTER_MS - 1)).toBe(0)
    e.observe([...tree, node('p2', 'part')], 5000)
    expect(LATER_JITTER_MS).toBe(90)
    expect(e.scale('p2', 5000 + LATER_JITTER_MS - 1)).toBe(0)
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
    expect(e.scale('c:x', 1000 + OPENING_DELAY_MS + STAGGER_MS)).toBe(0)
    expect(e.scale('c:x', 1000 + OPENING_DELAY_MS + 2 * STAGGER_MS + GROW_MS)).toBe(1)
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
    expect(e.growing(OPENING_DELAY_MS + 3 * STAGGER_MS + GROW_MS + 1)).toBe(false)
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
    // cubic in-out: slow at the start, so a quarter of the time moves well under a quarter of the way
    expect((flyAt(from, to, FLY_MS / 4).k - from.k) / (to.k - from.k)).toBeLessThan(0.1)
  })

  it('moves the zoom in a straight line, with the same ease as the centre', () => {
    const half = flyAt(from, to, FLY_MS / 2)
    expect(half.k).toBeCloseTo((from.k + to.k) / 2)
    expect(half.x).toBeCloseTo(50)
    const early = flyAt(from, to, FLY_MS / 4)
    expect((early.k - from.k) / (to.k - from.k)).toBeCloseTo(early.x / 100)
  })

  it('never goes past the end', () => {
    expect(flyAt(from, to, FLY_MS * 3).k).toBeCloseTo(to.k)
  })

  it('takes 1600 ms', () => {
    expect(FLY_MS).toBe(1600)
  })
})

describe('Entrance.appearance', () => {
  it('rises in a straight line from 0 to 1 over the growth time, and is 1 without motion', () => {
    const entrance = new Entrance(true, () => 0)
    entrance.observe([{ id: 'a', level: 'root' }], 0)
    expect(entrance.appearance('a', OPENING_DELAY_MS - 1)).toBe(0)
    expect(entrance.appearance('a', OPENING_DELAY_MS + GROW_MS / 2)).toBeCloseTo(0.5)
    expect(entrance.appearance('a', OPENING_DELAY_MS + GROW_MS * 3)).toBe(1)
    expect(entrance.appearance('gone', 0)).toBe(1)
    expect(new Entrance(false).appearance('a', 0)).toBe(1)
  })
})
