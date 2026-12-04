import { describe, expect, it } from 'vitest'

import { carryPositions, parentId } from './carry'
import { clusterId, moduleId, ROOT_ID, type Level, type ViewNode } from './view'

const node = (id: string, level: Level, x?: number): ViewNode => ({
  id,
  level,
  part: level === 'part' ? 1 : -1,
  cluster: 'k',
  module: 'site',
  group: 'k',
  label: id,
  kind: 'data',
  tone: 0,
  size: 1,
  collapsed: false,
  radius: 10,
  x,
  y: x,
  z: 0,
})

describe('parentId', () => {
  it('names the node each level opens from', () => {
    expect(parentId(node('p1', 'part'))).toBe(clusterId('k'))
    expect(parentId(node('c', 'cluster'))).toBe(moduleId('site'))
    expect(parentId(node('m', 'module'))).toBe(ROOT_ID)
    expect(parentId(node(ROOT_ID, 'root'))).toBeNull()
  })
})

describe('carryPositions', () => {
  it('keeps a node where it was, with its pin', () => {
    const before = { ...node('a', 'part', 40), fx: 40, fy: 40 }
    const next = [node('a', 'part')]
    carryPositions(new Map([['a', before]]), next)
    expect(next[0]).toMatchObject({ x: 40, y: 40, fx: 40, fy: 40 })
  })

  it('starts what has just opened at its parent, 10 to 35 units away at a random angle', () => {
    const area = node(clusterId('k'), 'cluster', 100)
    const next = [node('p1', 'part'), node('p2', 'part')]
    let i = 0
    const dice = [0, 0, 0.5, 1]
    carryPositions(new Map([[area.id, area]]), next, [], () => dice[i++ % 4])
    expect(next[0]).toMatchObject({ x: 110, y: 100 })
    expect(next[1].x).toBeCloseTo(100 - 35)
    expect(next[1].y).toBeCloseTo(100)
  })

  it('starts a domain near its anchor direction, 120 units out, and a part with no parent at its neighbours', () => {
    const [n1, n2] = [node('n1', 'part', 100), node('n2', 'part', 300)]
    const next = [
      node('root', 'root'),
      node('m:a', 'module'),
      node('m:b', 'module'),
      node('x', 'part'),
      n1,
      n2,
    ]
    next[3].cluster = 'gone'
    const links = [
      { source: 'x', target: 'n1' },
      { source: 'n2', target: 'x' },
    ]
    carryPositions(
      new Map([
        ['n1', n1],
        ['n2', n2],
      ]),
      next,
      links,
      () => 0,
    )
    // the first of two domains is at the top: its anchor's direction is up
    expect(next[1].x).toBeCloseTo(10)
    expect(next[1].y).toBeCloseTo(-120)
    expect(next[2].y).toBeCloseTo(120)
    expect(next[3].x).toBeCloseTo(210)
    expect(next[3].y).toBeCloseTo(200)
  })
})
