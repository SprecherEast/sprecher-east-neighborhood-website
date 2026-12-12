import { describe, expect, it } from 'vitest'

import {
  BADGE,
  badgeCentre,
  badgeRadius,
  badgeText,
  drawRank,
  GLOW,
  glowAlpha,
  glowPulse,
  glowReach,
  HUB,
  NOTE_STROKE,
  PIN,
  polygonPoints,
  RING,
  ringDashOffset,
  shapeOf,
  SQUARES,
  stepMarker,
  watchDot,
  cullLayerBadges,
  layerBadges,
} from './nodeSpec'
import type { ViewNode } from './view'

const part = (kind: string, type = ''): Pick<ViewNode, 'level' | 'kind' | 'type'> => ({
  level: 'part',
  kind,
  type,
})

describe('the agreed node shapes', () => {
  it('makes a table a rounded square, an endpoint a hexagon, a library an octagon', () => {
    expect(shapeOf(part('data', 'collection'))).toBe('table')
    expect(shapeOf(part('api', 'endpoint'))).toBe('hexagon')
    expect(shapeOf(part('library', 'library'))).toBe('octagon')
  })

  it('makes an agent a diamond, a check a triangle and a rule a squarer rounded square', () => {
    expect(shapeOf(part('agent', 'skill'))).toBe('diamond')
    expect(shapeOf(part('rule', 'ci-workflow'))).toBe('triangle')
    expect(shapeOf(part('rule', 'check'))).toBe('triangle')
    expect(shapeOf(part('rule', 'guideline'))).toBe('rule')
  })

  it('makes everything else a circle, and every group a circle whatever its kind', () => {
    expect(shapeOf(part('ui', 'screen'))).toBe('circle')
    expect(shapeOf(part('doc', 'note'))).toBe('circle')
    expect(shapeOf({ level: 'cluster', kind: 'data', type: '' })).toBe('circle')
    expect(shapeOf({ level: 'root', kind: 'area', type: '' })).toBe('circle')
  })

  it('has the squares half 0.95r, with corners 0.3 (table) and 0.15 (rule) of that', () => {
    expect(SQUARES.table).toEqual({ half: 0.95, corner: 0.3 })
    expect(SQUARES.rule).toEqual({ half: 0.95, corner: 0.15 })
  })

  it('has the polygons at their radius and turn, the first corner at the turn', () => {
    const [hex] = polygonPoints('hexagon', 0, 0, 10)
    expect(Math.hypot(hex.x, hex.y)).toBeCloseTo(11)
    expect(Math.atan2(hex.y, hex.x)).toBeCloseTo(Math.PI / 6)
    expect(polygonPoints('hexagon', 0, 0, 10)).toHaveLength(6)
    const [oct] = polygonPoints('octagon', 0, 0, 10)
    expect(Math.hypot(oct.x, oct.y)).toBeCloseTo(10.8)
    expect(Math.atan2(oct.y, oct.x)).toBeCloseTo(Math.PI / 8)
    expect(polygonPoints('octagon', 0, 0, 10)).toHaveLength(8)
    const diamond = polygonPoints('diamond', 5, 5, 10)
    expect(diamond).toHaveLength(4)
    expect(diamond[0].x).toBeCloseTo(5 + 13)
    expect(diamond[0].y).toBeCloseTo(5)
    const [tri] = polygonPoints('triangle', 0, 0, 10)
    expect(tri.x).toBeCloseTo(0)
    expect(tri.y).toBeCloseTo(-13.5)
    expect(polygonPoints('triangle', 0, 0, 10)).toHaveLength(3)
  })
})

describe('the agreed workflow step', () => {
  it('puts its number in the middle, weight 700 and 0.95r, and rings one that needs the reader', () => {
    expect(stepMarker(10, false)).toEqual({ size: 9.5, weight: 700, ring: null })
    expect(stepMarker(10, true)).toEqual({
      size: 9.5,
      weight: 700,
      ring: { width: 2, radius: 12.5 },
    })
  })
})

describe('the agreed glow', () => {
  it('reaches r * 3.2 for the centre and r * 2.5 for the rest, from r * 0.6', () => {
    expect(GLOW.from).toBe(0.6)
    expect(glowReach('root', 10, 1)).toBeCloseTo(32)
    expect(glowReach('module', 10, 1)).toBeCloseTo(25)
  })

  it('pulses 1 + sin(now / 900 + x * 0.01) * 0.08, and stands still without motion', () => {
    expect(glowPulse(0, 0, true)).toBe(1)
    expect(glowPulse(900 * (Math.PI / 2), 0, true)).toBeCloseTo(1.08)
    expect(glowPulse(5000, 30, false)).toBe(1)
  })

  it('is 0.28, or 0.45 when selected, and the map’s green 0.16, or 0.3 when selected', () => {
    expect(glowAlpha({ selected: false, green: false })).toBe(0.28)
    expect(glowAlpha({ selected: true, green: false })).toBe(0.45)
    expect(glowAlpha({ selected: false, green: true })).toBe(0.16)
    expect(glowAlpha({ selected: true, green: true })).toBe(0.3)
  })
})

describe('the agreed groups', () => {
  it('fills a domain at 0.24 and an area at 0.16, strokes 3 and 2.2, dashed [4,3] when closed, dot 0.38r', () => {
    expect(HUB.module).toEqual({ fill: 0.24, stroke: 3 })
    expect(HUB.cluster).toEqual({ fill: 0.16, stroke: 2.2 })
    expect(HUB.dash).toEqual([4, 3])
    expect(HUB.dot).toBe(0.38)
  })

  it('strokes the centre 2 in the light at 0.7 and a note 1.5 at 0.6', () => {
    expect(HUB.centreStroke).toEqual({ width: 2, alpha: 0.7 })
    expect(NOTE_STROKE).toEqual({ width: 1.5, alpha: 0.6 })
  })
})

describe('the agreed count badge', () => {
  it('sits at the upper right, radius max(6.5, 8 / sqrt(k)), and shows 99 for more', () => {
    expect(badgeCentre(100, 100, 10)).toEqual({ x: 107.8, y: 92.2 })
    expect(badgeRadius(1)).toBe(8)
    expect(badgeRadius(4)).toBe(6.5)
    expect(badgeText(7)).toBe('7')
    expect(badgeText(240)).toBe('99')
    expect(BADGE).toEqual({ stroke: 1.2, weight: 600, text: 1.05 })
  })
})

describe('the agreed marks', () => {
  it('shows a watch-out dot only above k 0.7, at the upper right, radius max(2.2, 0.32r)', () => {
    expect(watchDot(10, 0.7)).toBeNull()
    expect(watchDot(10, 1)).toEqual({ dx: 7.5, dy: -7.5, radius: 3.2 })
    expect(watchDot(4, 1)?.radius).toBe(2.2)
  })

  it('puts a pin dot of radius 2 at y + r + 3.5', () => {
    expect(PIN).toEqual({ radius: 2, gap: 3.5 })
  })

  it('has a ring of width 1.6 / sqrt(k), dash [5,4], radius r + 6, turning at -now / 35', () => {
    expect(RING).toEqual({ width: 1.6, dash: [5, 4], gap: 6, hover: 0.6 })
    expect(ringDashOffset(700, true)).toBe(-20)
    expect(ringDashOffset(700, false)).toBe(0)
  })

  it('draws tables and endpoints first, then parts, areas, domains and the centre', () => {
    const rank = (level: ViewNode['level'], kind: string) => drawRank({ level, kind })
    expect(rank('part', 'data')).toBeLessThan(rank('part', 'ui'))
    expect(rank('part', 'api')).toBe(rank('part', 'data'))
    expect(rank('part', 'ui')).toBeLessThan(rank('cluster', 'area'))
    expect(rank('cluster', 'area')).toBeLessThan(rank('module', 'area'))
    expect(rank('module', 'area')).toBeLessThan(rank('root', 'area'))
  })
})

describe('the layer badges and the marks on the lines to remove', () => {
  it('take a corner that hides no line’s mark, and still show where every corner would', () => {
    const node = { id: 'a', level: 'cluster', x: 0, y: 0, radius: 13, removes: 12 } as ViewNode
    const first = layerBadges(node, 1, 0)[0]
    // a mark right where the first corner's pill would be
    const mark = { x: first.x + first.w / 2, y: first.y + first.h / 2, r: 6 }
    cullLayerBadges([node], 1, [mark])
    const [pill] = layerBadges(node, 1)
    expect(pill).toBeDefined()
    const hits = (b: typeof pill) =>
      Math.hypot(
        mark.x - Math.max(b.x, Math.min(mark.x, b.x + b.w)),
        mark.y - Math.max(b.y, Math.min(mark.y, b.y + b.h)),
      ) < mark.r
    expect(hits(pill)).toBe(false)
    const everywhere = [0, 1, 2, 3].map((c) => {
      const b = layerBadges(node, 1, c)[0]
      return { x: b.x + b.w / 2, y: b.y + b.h / 2, r: 30 }
    })
    cullLayerBadges([node], 1, everywhere)
    expect(layerBadges(node, 1)).toHaveLength(1)
  })
})
