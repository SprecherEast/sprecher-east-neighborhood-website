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

  it('starts what has just opened around the node it opened from', () => {
    const area = node(clusterId('k'), 'cluster', 100)
    const next = [node('p1', 'part'), node('p2', 'part')]
    carryPositions(new Map([[area.id, area]]), next)
    for (const part of next)
      expect(Math.hypot((part.x ?? 0) - 100, (part.y ?? 0) - 100)).toBeLessThanOrEqual(30)
    expect(next[0].x).not.toBe(next[1].x)
  })
})
