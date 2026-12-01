import { describe, expect, it } from 'vitest'

import { fanGroups, groupsOf, packGroups } from './groups'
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

describe('fanGroups', () => {
  const radii = [60, 54, 31, 25, 25]
  const gap = 40
  const hub = 12
  const at = fanGroups(radii, gap, hub)

  it('sets every group round the hub, clear of it and of each other by the gap', () => {
    at.forEach((p, i) => {
      expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(hub + gap + radii[i] - 0.5)
      for (let j = i + 1; j < at.length; j++)
        expect(Math.hypot(p.x - at[j].x, p.y - at[j].y)).toBeGreaterThanOrEqual(
          radii[i] + radii[j] + gap - 0.5,
        )
    })
  })

  it('faces outward (along +x): the largest group straight out, none on the side toward the root', () => {
    const largest = at[0]
    expect(Math.abs(Math.atan2(largest.y, largest.x))).toBeLessThan(0.05)
    for (const p of at)
      expect(Math.abs(Math.atan2(p.y, p.x))).toBeLessThanOrEqual((2 * Math.PI) / 3 + 0.01)
  })

  it('keeps the groups close round the hub rather than far beyond it', () => {
    for (const p of at) expect(Math.hypot(p.x, p.y)).toBeLessThan(hub + gap + 60 + 3 * 60)
  })

  it('places a lone group straight out', () => {
    expect(fanGroups([30], gap, hub)[0]).toMatchObject({ y: 0 })
  })
})
