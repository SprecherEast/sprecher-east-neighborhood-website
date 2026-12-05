import { describe, expect, it } from 'vitest'

import { better, rivalsOf, scoreOf, standAway } from './labelAway'
import { distanceToBox, leaderDistance, leadersCross, type Oriented } from './labelPlace'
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
    // an area's node beside the short way down: without its clearance the line would graze it
    const area = node('C', 'cluster', -10, 28, 6)
    const found = away({ owners: [a, area] })
    if (!found) throw new Error('a place is free')
    expect(leaderDistance(found.leader, -10, 28)).toBeGreaterThan(6 + 8 / 2)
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

  it('stands nearer its own node than any rival node', () => {
    const gap = (spot: Oriented, n: ViewNode) => distanceToBox(spot, n.x ?? 0, n.y ?? 0) - n.radius
    // a rival far to the side: the place below A is still A's
    const aside = node('R', 'module', 150, 50)
    const found = away({ rivals: [a, aside] })
    if (!found) throw new Error('a place nearer A is free')
    expect(gap(found.spot, a)).toBeLessThan(gap(found.spot, aside))
    // a rival right in the free band below: every free place is nearer it, so there is none
    const below = node('S', 'module', 0, 50)
    expect(away({ rivals: [a, below] })).toBeUndefined()
  })

  it('covers no node, moving aside from one in the way', () => {
    // only a band 38 to 62 below A is free, and an area's node sits in it straight below
    const band = (spot: Oriented) => spot.cy - spot.h / 2 > 38 && spot.cy + spot.h / 2 < 62
    const area = node('C', 'cluster', 0, 50, 3)
    const found = away({ free: band, owners: [a, area] })
    if (!found) throw new Error('a place beside the area is free')
    expect(distanceToBox(found.spot, 0, 50)).toBeGreaterThan(3)
  })
})

describe('rivalsOf, what a name set away must stand nearer its own node than', () => {
  const hubs = [node('G', 'module', 0, 0)]
  const owners = [...hubs, node('C', 'cluster', 50, 0)]
  it('is the centre and the groups for a group’s name', () => {
    expect(rivalsOf(hubs[0], hubs, owners)).toBe(hubs)
  })
  it('is every area’s node too for an area’s or a part’s name', () => {
    expect(rivalsOf(owners[1], hubs, owners)).toBe(owners)
    expect(rivalsOf(node('P', 'part', 9, 9), hubs, owners)).toBe(owners)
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
