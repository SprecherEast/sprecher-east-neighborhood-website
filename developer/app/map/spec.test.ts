import { describe, expect, it } from 'vitest'

import { radialTargets } from './radial'
import {
  ALPHA_KEEP,
  anchorOf,
  chargeOf,
  childShare,
  hasChildren,
  linkStrength,
  restingLength,
  ringsOf,
  SPEED_CAP,
  VELOCITY_KEEP,
} from './spec'
import { AlphaClock, specForce } from './specForce'
import type { Level, ViewLink, ViewNode } from './view'
import { partRadius } from './viewNode'

const node = (id: string, level: Level, extra: Partial<ViewNode> = {}): ViewNode => ({
  id,
  level,
  part: level === 'part' ? 1 : -1,
  cluster: level === 'part' || level === 'cluster' ? 'k' : '',
  module: level === 'root' ? '' : 'site',
  group: id,
  label: id,
  kind: 'ui',
  tone: 0,
  size: 1,
  collapsed: false,
  radius: 10,
  x: 0,
  y: 0,
  ...extra,
})
const link = (a: ViewNode, b: ViewNode, layer = 'code', count = 1, tree = false): ViewLink => ({
  key: `${a.id}|${b.id}`,
  source: a,
  target: b,
  layer,
  count,
  tree,
})

describe('sizes and charges', () => {
  it('sizes parts by kind from their links', () => {
    expect(partRadius(16, 'ui')).toBeCloseTo(6.5 + Math.min(6, 4 * 1.25))
    expect(partRadius(10000, 'ui')).toBe(12.5)
    expect(partRadius(4, 'data')).toBeCloseTo(4.5 + 2 * 0.9)
    expect(partRadius(10000, 'api')).toBe(9.5)
    expect(partRadius(100, 'doc')).toBe(8)
  })

  it('charges the centre 2600, a domain 2200, an area 1500, a table or endpoint 190 and a part 330', () => {
    expect(
      ['root', 'module', 'cluster'].map((l) => chargeOf({ level: l as Level, kind: 'ui' })),
    ).toEqual([2600, 2200, 1500])
    expect(chargeOf({ level: 'part', kind: 'data' })).toBe(190)
    expect(chargeOf({ level: 'part', kind: 'api' })).toBe(190)
    expect(chargeOf({ level: 'part', kind: 'ui' })).toBe(330)
  })
})

describe('lines', () => {
  const [root, domain] = [node('root', 'root'), node('m:site', 'module', { size: 4 })]
  const area = node('c:k', 'cluster', { size: 16 })
  const part = node('p1', 'part')
  const other = node('p2', 'part')

  it('rests at 250 from the centre to a domain, 190 plus 9 root-children to an area, 58 plus 7 to a part', () => {
    expect(restingLength(link(root, domain, 'structure', 1, true))).toBe(250)
    expect(restingLength(link(domain, area, 'structure', 1, true))).toBe(190 + 4 * 9)
    expect(restingLength(link(area, part, 'structure', 1, true))).toBe(58 + 4 * 7)
  })

  it('rests by type: data 70, flow 150, uses 120, applies 260, everything else 180', () => {
    const at = (layer: string) => restingLength(link(part, other, layer))
    expect([
      at('data'),
      at('ui'),
      at('api'),
      at('code'),
      at('libraries'),
      at('rules'),
      at('docs'),
    ]).toEqual([70, 150, 150, 120, 120, 260, 180])
  })

  it('pulls at 0.55 on the drill-down; others by base, group and relationship count', () => {
    expect(linkStrength(link(domain, area, 'structure', 1, true))).toBe(0.55)
    expect(linkStrength(link(part, other, 'data', 1))).toBeCloseTo(0.12 * 1 * 1)
    expect(linkStrength(link(part, other, 'ui', 7))).toBeCloseTo(
      0.045 * Math.min(3, 1 + Math.log2(7)),
    )
    expect(linkStrength(link(part, other, 'rules', 1000))).toBeCloseTo(0.006 * 3)
    expect(linkStrength(link(part, other, 'docs', 1))).toBeCloseTo(0.03)
    // a line with a group at either end pulls at 0.22 of that
    expect(linkStrength(link(area, other, 'data', 1))).toBeCloseTo(0.12 * 0.22)
    expect(hasChildren(area)).toBe(true)
    expect(hasChildren(part)).toBe(false)
  })

  it('moves the child end 0.85 on a drill-down line and half on the others', () => {
    expect(childShare(link(domain, area, 'structure', 1, true))).toBe(0.85)
    expect(childShare(link(part, other))).toBe(0.5)
  })

  it('has no tree pull and only a quarter of a data line in the mind map', () => {
    expect(linkStrength(link(domain, area, 'structure', 1, true), 'mind')).toBe(0)
    expect(linkStrength(link(part, other, 'code'), 'mind')).toBe(0)
    expect(linkStrength(link(part, other, 'data'), 'mind')).toBeCloseTo(0.25 * 0.12)
  })
})

describe('the anchors and rings', () => {
  it('puts domain i of N on an ellipse 380 by 300, the first at the top', () => {
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => anchorOf(i, 4))
    expect([a.x, a.y]).toEqual([expect.closeTo(0, 9), -300])
    expect([b.x, b.y]).toEqual([380, expect.closeTo(0, 9)])
    expect([c.x, c.y]).toEqual([expect.closeTo(0, 9), 300])
    expect([d.x, d.y]).toEqual([-380, expect.closeTo(0, 9)])
  })

  it('sizes the rings from the leaf count', () => {
    expect(ringsOf(10)).toEqual([
      0,
      780 * 0.3 < 240 ? 240 : 780 * 0.3,
      780 * 0.64 < 500 ? 500 : 780 * 0.64,
      780,
      980,
    ])
    const r3 = (2000 * 30) / (2 * Math.PI)
    expect(ringsOf(2000)).toEqual([
      0,
      Math.max(240, r3 * 0.3),
      Math.max(500, r3 * 0.64),
      r3,
      r3 + 200,
    ])
  })

  it('places each child at the middle of its span, by its leaf count, from -0.75 pi round to 1.25 pi', () => {
    const nodes = [
      node('root', 'root'),
      node('m:a', 'module', { module: 'a' }),
      node('m:b', 'module', { module: 'b' }),
      node('c:a1', 'cluster', { module: 'a', cluster: 'a1' }),
      node('p1', 'part', { module: 'a', cluster: 'a1' }),
      node('p2', 'part', { module: 'a', cluster: 'a1' }),
      node('p3', 'part', { module: 'a', cluster: 'a1', kind: 'data' }),
    ]
    const t = radialTargets(nodes)
    const rings = ringsOf(3)
    // a holds two leaves (the table floats free), b holds one: spans of two thirds and one third of 2 pi
    const spanA = (2 * Math.PI * 2) / 3
    const midA = -0.75 * Math.PI + spanA / 2
    expect(t.get('m:a')?.x).toBeCloseTo(Math.cos(midA) * rings[1])
    expect(t.get('m:a')?.y).toBeCloseTo(Math.sin(midA) * rings[1])
    const midB = -0.75 * Math.PI + spanA + (2 * Math.PI) / 6
    expect(t.get('m:b')?.x).toBeCloseTo(Math.cos(midB) * rings[1])
    const q = Math.cos(-0.75 * Math.PI + spanA / 4)
    expect(t.get('p1')?.x).toBeCloseTo(q * rings[3])
    expect(t.has('p3')).toBe(false)
    expect(t.get('root')).toEqual({ x: 0, y: 0 })
  })
})

describe('one tick', () => {
  it('repels a pair by the charge over the distance squared along dx, and skips a pair beyond 1300', () => {
    const a = node('a', 'part', { x: 0, y: 0, radius: 1 })
    const b = node('b', 'part', { x: 100, y: 0, radius: 1 })
    const far = node('f', 'part', { x: 5000, y: 0, radius: 1 })
    const force = specForce('organic', () => [])
    force.initialize([a, b, far] as never)
    force(1)
    // q = 330, alpha 1, d2 = 1e4: k = 0.033, so dx * k = 3.3 apart, then the gravity of 0.0012 * pos
    expect((b as { vx?: number }).vx).toBeCloseTo(3.3 - 100 * 0.0012, 6)
    expect((a as { vx?: number }).vx).toBeCloseTo(-3.3, 6)
    expect((far as { vx?: number }).vx).toBeCloseTo(-5000 * 0.0012, 6)
  })

  it('keeps off by the sizes and 10 more, 60 when both hold others, pushing 0.3 of the overlap', () => {
    const a = node('a', 'part', { x: 0, y: 0, radius: 10 })
    const b = node('b', 'part', { x: 10, y: 0, radius: 10 })
    const force = specForce('organic', () => [])
    force.initialize([a, b] as never)
    force(0.01)
    // overlap 30 - 10 = 20 of 30: 0.3 * 20 * dx / d = 6 each way (the charge's share is tiny at this alpha)
    expect((b as { vx?: number }).vx).toBeGreaterThan(5.9)
    const [g, h] = [
      node('g', 'cluster', { x: 0, y: 0, radius: 10 }),
      node('h', 'cluster', { x: 10, y: 0, radius: 10 }),
    ]
    const again = specForce('organic', () => [])
    again.initialize([g, h] as never)
    again(0.01)
    expect((h as { vx?: number }).vx).toBeGreaterThan(0.3 * 60)
  })

  it('pulls the centre, the domain anchors and the rest by 0.1, 0.03 and 0.0012 of alpha', () => {
    const far = node('m:z', 'module', { x: 3000, y: 0 })
    const [lone, other] = [node('root', 'root', { x: 50, y: 0 }), far]
    const force = specForce('organic', () => [])
    force.initialize([lone, other] as never)
    force(1)
    expect((lone as { vx?: number }).vx).toBeCloseTo(-5, 6)
    // the only domain anchors at the top, (0, -300)
    expect((other as { vy?: number }).vy).toBeCloseTo(-300 * 0.03, 6)
  })

  it('keeps the speed from passing the cap once the library has kept 0.58 of it', () => {
    const a = node('a', 'part', { x: 0, y: 0 })
    ;(a as { vx?: number }).vx = 10000
    const force = specForce('organic', () => [])
    force.initialize([a] as never)
    force(1)
    expect(Math.hypot((a as { vx?: number }).vx ?? 0, 0) * VELOCITY_KEEP).toBeCloseTo(SPEED_CAP, 6)
  })

  it('stretches a line by (d - length) / d of alpha and strength, the child end taking the share', () => {
    const [p, c] = [
      node('c:k', 'cluster', { size: 1, x: 0, y: 0, radius: 1 }),
      node('p1', 'part', { x: 200, y: 0, radius: 1 }),
    ]
    const l = link(p, c, 'structure', 1, true)
    const force = specForce('organic', () => [l])
    force.initialize([p, c] as never)
    force(0.5)
    // length 65, stretch 135: 135 / 200 * 200 * 0.5 * 0.55 = 37.125; the child gets 0.85 of it
    const pull = 135 * 0.5 * 0.55
    expect((c as { vx?: number }).vx).toBeGreaterThan(-pull * 0.85 - 5)
    expect((c as { vx?: number }).vx).toBeLessThan(-pull * 0.85 + 5)
    expect((p as { vx?: number }).vx).toBeGreaterThan(pull * 0.15 - 5)
  })

  it('does nothing below the alpha floor of 0.004', () => {
    const a = node('a', 'part', { x: 10, y: 0 })
    const force = specForce('organic', () => [])
    force.initialize([a] as never)
    force(0.003)
    expect((a as { vx?: number }).vx).toBeUndefined()
  })
})

describe('the alpha clock', () => {
  it('runs from 1, sets alpha to 0.25 after 260 ticks, and decays by 0.988', () => {
    expect(ALPHA_KEEP).toBe(0.988)
    const clock = new AlphaClock()
    clock.restart()
    let alpha = 1
    let a = 1
    for (let i = 0; i < 261; i++) {
      a = clock.read(alpha)
      alpha *= ALPHA_KEEP
    }
    expect(a).toBeCloseTo(0.25, 9)
    expect(clock.read(alpha)).toBeCloseTo(0.25 * ALPHA_KEEP, 9)
  })

  it('raises alpha to at least 0.7 when nodes change, to the floor asked, and holds 0.3 in a drag', () => {
    const clock = new AlphaClock()
    clock.restart()
    clock.read(0.5)
    clock.restart()
    expect(clock.read(1)).toBeCloseTo(0.7)
    clock.raise(1)
    clock.restart()
    expect(clock.read(1)).toBeCloseTo(1)
    clock.reheat(0.25)
    clock.hold(true)
    expect(clock.read(0.01)).toBe(0.3)
  })
})
