import { describe, expect, it } from 'vitest'

import { placeLabels } from './labelPlacing'
import type { Look } from './paint2d'
import { palette } from './paint2d.testkit'
import type { ViewNode } from './view'

const look = (over: Partial<Look> = {}): Look => ({
  palette,
  areas: ['#336699'],
  focus: null,
  selected: null,
  ...over,
})
const node = (
  id: string,
  level: ViewNode['level'],
  x: number,
  over: Partial<ViewNode> = {},
): ViewNode =>
  ({ id, label: id, level, kind: 'ui', x, y: 0, radius: 10, tone: 0, ...over }) as ViewNode
const input = { dim: () => 1, ap: () => 1, degree: () => 0 }

describe('the names that must show', () => {
  const measure = (_n: unknown, size: number, t: string) => t.length * size * 0.6
  it('names each child of the open group picked, at a zoom too far out for an area’s name', () => {
    const g = node('G', 'module', 0, { y: 0, label: 'Group' })
    const c1 = node('C1', 'cluster', -300, { y: 200, collapsed: true, label: 'First area' })
    const c2 = node('C2', 'cluster', 300, { y: 200, collapsed: true, label: 'Second area' })
    const parentOf = (id: string) => (id === 'G' ? undefined : g)
    const k = 0.25
    const seen = (selected: string | null) =>
      new Set(
        placeLabels([g, c1, c2], k, look({ selected }), { ...input, parentOf }, measure).map(
          (p) => p.node.id,
        ),
      )
    expect(seen(null).has('C1')).toBe(false)
    expect([...seen('G')].sort()).toEqual(['C1', 'C2', 'G'])
  })
})
