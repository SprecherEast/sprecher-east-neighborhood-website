import { describe, expect, it } from 'vitest'

import { settle } from './layoutSim.testkit'
import type { ViewNode } from './view'

type Pt = { x: number; y: number }

/** The screen room the map is fitted into, the shorter side, in CSS pixels. */
const SCREEN_PX = 760
const BADGE_PX = 9
const NAME_PX_PER_LETTER = 7.5
const NAME_HEIGHT_PX = 15
const NAME_GAP_PX = 16

/** The corners of a rectangle from `from` along `angle`, `w` long and `h` wide, centred on that line. */
function box(from: Pt, angle: number, w: number, h: number): Pt[] {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return [
    [0, -h / 2],
    [w, -h / 2],
    [w, h / 2],
    [0, h / 2],
  ].map(([u, v]) => ({ x: from.x + u * c - v * s, y: from.y + u * s + v * c }))
}

/** Whether two convex polygons overlap (separating axes). */
function overlap(a: Pt[], b: Pt[]): boolean {
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i++) {
      const [p, q] = [poly[i], poly[(i + 1) % poly.length]]
      const axis = { x: q.y - p.y, y: p.x - q.x }
      const proj = (pts: Pt[]) => pts.map((r) => r.x * axis.x + r.y * axis.y)
      const [pa, pb] = [proj(a), proj(b)]
      if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false
    }
  return true
}

describe('the settled organic layout, as drawn', () => {
  const { nodes } = settle('organic')
  const areas = nodes.filter((n) => n.level === 'cluster')
  // the zoom the whole map is fitted at into the screen
  const xs = nodes.map((n) => n.x ?? 0)
  const ys = nodes.map((n) => n.y ?? 0)
  const k =
    SCREEN_PX / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  const px = (n: number) => n / k
  const badge = (n: ViewNode) => {
    const c = { x: (n.x ?? 0) + n.radius * 0.8, y: (n.y ?? 0) - n.radius * 0.8 }
    const r = px(BADGE_PX)
    return [
      { x: c.x - r, y: c.y - r },
      { x: c.x + r, y: c.y - r },
      { x: c.x + r, y: c.y + r },
      { x: c.x - r, y: c.y + r },
    ]
  }
  // a name runs outward along its spoke from the root, just outside its node
  const name = (n: ViewNode) => {
    const t = Math.atan2(n.y ?? 0, n.x ?? 0)
    const d = n.radius + px(NAME_GAP_PX)
    return box(
      { x: (n.x ?? 0) + Math.cos(t) * d, y: (n.y ?? 0) + Math.sin(t) * d },
      t,
      px(n.label.length * NAME_PX_PER_LETTER),
      px(NAME_HEIGHT_PX),
    )
  }

  it('lets no area’s badge touch another’s, in any domain', () => {
    for (let a = 0; a < areas.length; a++)
      for (let b = a + 1; b < areas.length; b++)
        expect(overlap(badge(areas[a]), badge(areas[b])), `${areas[a].id} ${areas[b].id}`).toBe(
          false,
        )
  })

  it('lets no area’s name touch another area’s name or badge, in any domain', () => {
    for (let a = 0; a < areas.length; a++)
      for (let b = 0; b < areas.length; b++) {
        if (a === b) continue
        expect(overlap(name(areas[a]), badge(areas[b])), `${areas[a].id} ${areas[b].id}`).toBe(
          false,
        )
        if (a < b)
          expect(overlap(name(areas[a]), name(areas[b])), `${areas[a].id} ${areas[b].id}`).toBe(
            false,
          )
      }
  })

  it('stands centred on the root, not lopsided to one side', () => {
    const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]
    expect(Math.abs((Math.max(...xs) + Math.min(...xs)) / 2)).toBeLessThan(w * 0.1)
    expect(Math.abs((Math.max(...ys) + Math.min(...ys)) / 2)).toBeLessThan(h * 0.1)
  })
})
