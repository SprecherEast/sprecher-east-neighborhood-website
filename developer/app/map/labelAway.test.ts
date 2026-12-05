import { describe, expect, it } from 'vitest'

import { better, scoreOf, standAway } from './labelAway'
import { leaderDistance, leadersCross, type Oriented } from './labelPlace'
import type { PlacedLabel } from './labelPlacing'
import type { ViewNode } from './view'

const node = (id: string, level: ViewNode['level'], x: number, y: number, radius = 10) =>
  ({ id, label: id, level, kind: 'ui', x, y, radius, tone: 0 }) as ViewNode

const a = node('A', 'module', 0, 0)
const room = { x0: -200, y0: -200, x1: 200, y1: 200 }
// the places by A are taken: only a place at least 40 below its centre is free
const farBelow = (spot: Oriented) => spot.cy - spot.h / 2 > 40

/** The name of A stood away from its node, with what it must keep clear of. */
const away = (over: Partial<Parameters<typeof standAway>[0]> = {}) =>
  standAway({
    node: a,
    variants: [{ lines: ['A'], w: 30, h: 12 }],
    k: 1,
    inner: room,
    free: farBelow,
    rivals: [a],
    owners: [a],
    badges: [],
    placed: [],
    leaders: [],
    clearance: 8,
    ...over,
  })

describe('standAway, the place of a name that must show when none by its node is free', () => {
  it('takes the nearest free place, below its node, with a leader line from the node’s edge', () => {
    const found = away()
    if (!found) throw new Error('a place is free')
    expect(Math.abs(found.spot.cx)).toBeLessThanOrEqual(found.spot.w / 2)
    expect(found.leader.y0).toBeCloseTo(10)
    expect(found.leader.x0).toBeCloseTo(0)
  })

  it('keeps its leader line clear of another group’s node by the clearance', () => {
    // only places left of x = -50 are free, and B sits on the level way there
    const other = node('B', 'module', -30, 0, 4)
    const left = (spot: Oriented) => spot.cx + spot.w / 2 < -50
    const found = away({ owners: [a, other], free: left })
    if (!found) throw new Error('a place is free')
    expect(leaderDistance(found.leader, -30, 0)).toBeGreaterThan(4 + 8)
  })

  it('keeps its leader line clear of an area’s node by half the clearance', () => {
    const area = node('C', 'cluster', 0, 28, 6)
    const found = away({ owners: [a, area] })
    if (!found) throw new Error('a place is free')
    expect(leaderDistance(found.leader, 0, 28)).toBeGreaterThan(6 + 4)
  })

  it('keeps its leader line off another node’s count badge, but not its own', () => {
    const found = away({ badges: [{ x: 0, y: 28, r: 5 }] })
    if (!found) throw new Error('a place is free')
    expect(leaderDistance(found.leader, 0, 28)).toBeGreaterThan(5 + 8)
  })

  it('crosses no other leader line', () => {
    const line = { x0: -60, y0: 30, x1: 60, y1: 30 }
    const found = away({ leaders: [line] })
    if (!found) throw new Error('a place beyond the line’s end is free')
    expect(leadersCross(found.leader, line)).toBe(false)
    expect(Math.abs(found.spot.cx)).toBeGreaterThan(60)
  })

  it('stands nearer its own node than any rival node, or not at all', () => {
    // a rival just under the free band: every place there is nearer it than A
    const rival = node('R', 'module', 0, 60, 10)
    const found = away({ rivals: [a, rival], owners: [a], free: farBelow })
    if (found) {
      const gap = (n: ViewNode) =>
        Math.hypot(found.spot.cx - (n.x ?? 0), found.spot.cy - (n.y ?? 0))
      expect(gap(a)).toBeLessThan(gap(rival))
    }
  })
})

describe('scoring a placing', () => {
  const label = (leader?: PlacedLabel['leader']) => ({ leader }) as PlacedLabel
  it('prefers fewer names left out, then fewer leader lines, then shorter ones', () => {
    const long = { x0: 0, y0: 0, x1: 0, y1: 100 }
    const short = { x0: 0, y0: 0, x1: 0, y1: 10 }
    expect(better(scoreOf([label(long)], 0), scoreOf([], 1))).toBe(true)
    expect(better(scoreOf([label()], 0), scoreOf([label(short)], 0))).toBe(true)
    expect(better(scoreOf([label(short)], 0), scoreOf([label(long)], 0))).toBe(true)
    expect(better(scoreOf([label(long)], 0), scoreOf([label(short)], 0))).toBe(false)
  })
})
