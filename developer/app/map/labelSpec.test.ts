import { describe, expect, it } from 'vitest'

import {
  boxOverlaps,
  CUT_AT,
  HALO,
  labelBasePx,
  labelBox,
  labelOpacity,
  labelOrder,
  labelRank,
  labelShown,
  labelSizeWorld,
  labelText,
  labelTop,
  labelWeight,
  labelZoom,
} from './labelSpec'
import type { ViewNode } from './view'

const node = (level: ViewNode['level'], kind = 'ui', over: Partial<ViewNode> = {}) =>
  ({ id: `${level}-${kind}`, level, kind, radius: 10, x: 0, y: 0, ...over }) as ViewNode

describe('the agreed label sizes', () => {
  it('has the base size by kind: centre 17, domain 15, area 12.5, part and note 11.5, table and endpoint 10.5', () => {
    expect(labelBasePx(node('root', 'area'))).toBe(17)
    expect(labelBasePx(node('module', 'area'))).toBe(15)
    expect(labelBasePx(node('cluster', 'area'))).toBe(12.5)
    expect(labelBasePx(node('part', 'ui'))).toBe(11.5)
    expect(labelBasePx(node('part', 'doc'))).toBe(11.5)
    expect(labelBasePx(node('part', 'data'))).toBe(10.5)
    expect(labelBasePx(node('part', 'api'))).toBe(10.5)
  })

  it('scales by clamp(sqrt(k), 0.85, 1.25) and is set in world units, px / k', () => {
    expect(labelZoom(0.1)).toBe(0.85)
    expect(labelZoom(1)).toBe(1)
    expect(labelZoom(4)).toBe(1.25)
    expect(labelSizeWorld(node('part', 'ui'), 1)).toBeCloseTo(11.5)
    expect(labelSizeWorld(node('part', 'ui'), 4)).toBeCloseTo((11.5 * 1.25) / 4)
  })

  it('weighs the centre and domains 700, areas 600 and the rest 500', () => {
    expect(labelWeight(node('root'))).toBe(700)
    expect(labelWeight(node('module'))).toBe(700)
    expect(labelWeight(node('cluster'))).toBe(600)
    expect(labelWeight(node('part'))).toBe(500)
  })

  it('sits centred under the node at y + r + 5 / k', () => {
    expect(labelTop(node('part', 'ui', { y: 100 }), 2)).toBeCloseTo(100 + 10 + 2.5)
  })
})

describe('the agreed label text', () => {
  const long = 'x'.repeat(50)

  it('cuts a label longer than 38 characters to 36 plus an ellipsis, except the selected or hovered part', () => {
    expect(CUT_AT).toEqual({ over: 38, keep: 36 })
    expect(labelText('x'.repeat(38), false)).toBe('x'.repeat(38))
    expect(labelText(long, false)).toBe(`${'x'.repeat(36)}…`)
    expect(labelText(long, true)).toBe(long)
  })
})

describe('the agreed show rules', () => {
  const show = (n: ViewNode, k: number, over: Partial<Parameters<typeof labelShown>[2]> = {}) =>
    labelShown(n, k, { selected: false, hovered: false, inFocus: false, ...over })

  it('always shows the centre and the domains', () => {
    expect(show(node('root'), 0.05)).toBe(true)
    expect(show(node('module'), 0.05)).toBe(true)
  })

  it('shows areas and notes above k 0.3, other parts above 0.85, tables and endpoints above 1.5', () => {
    expect(show(node('cluster'), 0.3)).toBe(false)
    expect(show(node('cluster'), 0.31)).toBe(true)
    expect(show(node('part', 'doc'), 0.31)).toBe(true)
    expect(show(node('part', 'ui'), 0.85)).toBe(false)
    expect(show(node('part', 'ui'), 0.86)).toBe(true)
    expect(show(node('part', 'data'), 1.5)).toBe(false)
    expect(show(node('part', 'api'), 1.51)).toBe(true)
  })

  it('shows everything above k 1.5', () => {
    expect(show(node('part', 'data'), 1.6)).toBe(true)
  })

  it('always shows the selected and the hovered part, and a part in focus above k 0.35', () => {
    expect(show(node('part', 'data'), 0.1, { selected: true })).toBe(true)
    expect(show(node('part', 'data'), 0.1, { hovered: true })).toBe(true)
    expect(show(node('part', 'data'), 0.35, { inFocus: true })).toBe(false)
    expect(show(node('part', 'data'), 0.36, { inFocus: true })).toBe(true)
  })
})

describe('the agreed label order', () => {
  it('ranks the centre 0, a domain 1, an area 2, a note 3, a part 4, a table or endpoint 5', () => {
    expect(labelRank(node('root'))).toBe(0)
    expect(labelRank(node('module'))).toBe(1)
    expect(labelRank(node('cluster'))).toBe(2)
    expect(labelRank(node('part', 'doc'))).toBe(3)
    expect(labelRank(node('part', 'ui'))).toBe(4)
    expect(labelRank(node('part', 'data'))).toBe(5)
    expect(labelRank(node('part', 'api'))).toBe(5)
  })

  it('puts the selected or hovered first, then focus parts (-2), then rank less min(0.9, degree / 40)', () => {
    const a = node('part', 'ui', { id: 'a' })
    const b = node('part', 'ui', { id: 'b' })
    const c = node('cluster', 'area', { id: 'c' })
    const order = labelOrder([a, b, c], {
      selected: 'b',
      hovered: null,
      focus: new Set(['a']),
      degree: (id) => (id === 'c' ? 400 : 0),
    }).map((n) => n.id)
    expect(order).toEqual(['b', 'a', 'c'])
    const plain = labelOrder([a, c], {
      selected: null,
      hovered: null,
      focus: null,
      degree: () => 0,
    })
    expect(plain.map((n) => n.id)).toEqual(['c', 'a'])
    const busy = labelOrder([a, c], {
      selected: null,
      hovered: null,
      focus: null,
      degree: (id) => (id === 'a' ? 400 : 0),
    })
    expect(busy.map((n) => n.id)).toEqual(['c', 'a'])
  })
})

describe('the agreed overlap rule', () => {
  it('boxes a label as its text width plus 3 / k by 1.2 times its size, centred under the node', () => {
    const box = labelBox(node('part', 'ui', { x: 50, y: 0 }), { width: 40, size: 10, k: 2 })
    expect(box.w).toBeCloseTo(41.5)
    expect(box.h).toBeCloseTo(12)
    expect(box.x).toBeCloseTo(50 - 41.5 / 2)
    expect(box.y).toBeCloseTo(10 + 2.5)
  })

  it('tells when two boxes overlap', () => {
    const a = { x: 0, y: 0, w: 10, h: 10 }
    expect(boxOverlaps(a, { x: 9, y: 9, w: 10, h: 10 })).toBe(true)
    expect(boxOverlaps(a, { x: 10, y: 0, w: 10, h: 10 })).toBe(false)
  })
})

describe('the agreed halo and opacity', () => {
  it('has a round halo 3.5 / k wide at 0.9', () => {
    expect(HALO).toEqual({ width: 3.5, alpha: 0.9 })
  })

  it('is dim * min(1, ap), and hidden while ap is under 0.3', () => {
    expect(labelOpacity(1, 1)).toBe(1)
    expect(labelOpacity(0.14, 1)).toBe(0.14)
    expect(labelOpacity(1, 0.5)).toBe(0.5)
    expect(labelOpacity(1, 0.29)).toBe(0)
  })
})
