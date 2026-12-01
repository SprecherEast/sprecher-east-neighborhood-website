import { describe, expect, it } from 'vitest'

import { badgeBox, keptBadges } from './badges'
import type { ViewNode } from './view'

const area = (id: string, x: number, size: number) =>
  ({ id, level: 'cluster', collapsed: true, size, radius: 8, x, y: 0 }) as ViewNode

describe('keptBadges', () => {
  it('keeps every badge while they stand apart', () => {
    const nodes = [area('c:a', 0, 9), area('c:b', 200, 3)]
    expect([...keptBadges(nodes, 1)].sort()).toEqual(['c:a', 'c:b'])
  })

  it('never lets two badges meet when zoomed out: the larger area keeps its badge', () => {
    // 30 units apart: apart at full zoom, on top of each other at a fifth of it, where a badge is five times larger
    const nodes = [area('c:small', 0, 3), area('c:big', 30, 40)]
    expect([...keptBadges(nodes, 1)].sort()).toEqual(['c:big', 'c:small'])
    const kept = keptBadges(nodes, 0.2)
    expect([...kept]).toEqual(['c:big'])
  })

  it('draws no badge for the root, an open node or a part', () => {
    const nodes = [
      { ...area('root', 0, 4), level: 'root' },
      { ...area('c:open', 300, 4), collapsed: false },
      { ...area('p1', 600, 1), level: 'part' },
    ] as ViewNode[]
    expect(keptBadges(nodes, 1).size).toBe(0)
  })

  it('puts the badge at the node’s upper right', () => {
    const box = badgeBox(area('c:a', 0, 9), 1)
    expect(box.x + box.w / 2).toBeGreaterThan(0)
    expect(box.y + box.h / 2).toBeLessThan(0)
  })
})
