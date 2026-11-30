import { describe, expect, it } from 'vitest'

import { groupsOf, packGroups } from './groups'
import type { ViewNode } from './view'

const part = (id: string, group: string, x: number, extra: Partial<ViewNode> = {}): ViewNode => ({
  id,
  part: 1,
  level: 'part',
  module: 'site',
  collapsed: false,
  cluster: 'k',
  group,
  label: id,
  kind: 'ui',
  tone: 0,
  size: 1,
  radius: 5,
  x,
  y: 0,
  ...extra,
})

describe('groupsOf', () => {
  it('names each group of an open area after its hub, else after the kind its parts share', () => {
    const groups = groupsOf([
      part('Charts', 'g:charts', 0, { hub: true, kind: 'area' }),
      part('Bar', 'g:charts', 10),
      part('Button', 'k|kind:ui', 100),
      part('Badge', 'k|kind:ui', 120),
      part('Alone', 'k|kind:rule', 300),
    ])
    expect(groups.map((g) => [g.text, g.size])).toEqual([
      ['Charts', 2],
      ['Screens and components', 2],
    ])
    expect(groups[1]).toMatchObject({ x: 110, reach: 15 })
  })

  it('names no groups in an area that forms only one, nor in a closed area', () => {
    expect(groupsOf([part('a', 'g', 0), part('b', 'g', 10)])).toEqual([])
    expect(groupsOf([{ ...part('c:k', 'k', 0), part: -1 }])).toEqual([])
  })
})

describe('packGroups', () => {
  it('sets the groups apart by the gap, never overlapping, around the middle', () => {
    const radii = [40, 12, 12, 20, 8, 30]
    const at = packGroups(radii, 24)
    for (let i = 0; i < radii.length; i++)
      for (let j = i + 1; j < radii.length; j++)
        expect(Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y)).toBeGreaterThanOrEqual(
          radii[i] + radii[j] + 24 - 1e-9,
        )
    const xs = at.flatMap((p, i) => [p.x - radii[i], p.x + radii[i]])
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0)
  })

  it('keeps the groups close: the whole fits in a small multiple of their own room', () => {
    const radii = Array.from({ length: 20 }, (_, i) => (i === 0 ? 110 : 20))
    const at = packGroups(radii, 24)
    const far = Math.max(...at.map((p, i) => Math.hypot(p.x, p.y) + radii[i]))
    const own = Math.sqrt(radii.reduce((sum, r) => sum + (r + 12) ** 2, 0))
    expect(far).toBeLessThan(own * 1.8)
  })
})
