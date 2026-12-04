import { describe, expect, it } from 'vitest'

import { domainShares, orbitForce, orbitTargets, RINGS } from './orbits'
import { angleOf, nodes } from './orbits.testkit'

describe('orbitTargets', () => {
  it('centres the root and spreads the domains evenly around it, a balanced star', () => {
    const t = orbitTargets(nodes, 'organic')
    expect(t.get('root')).toMatchObject({ x: 0, y: 0 })
    const angles = ['m:a', 'm:b', 'm:c'].map((id) => angleOf(t.get(id) as { x: number; y: number }))
    const gaps = angles.map(
      (a, i) => (((angles[(i + 1) % 3] - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI),
    )
    for (const gap of gaps) expect(gap).toBeCloseTo((2 * Math.PI) / 3)
    const radii = ['m:a', 'm:b', 'm:c'].map((id) => {
      const p = t.get(id) as { x: number; y: number }
      return Math.hypot(p.x, p.y)
    })
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(1e-6)
    for (const id of ['m:a', 'm:b', 'm:c']) {
      const p = t.get(id) as { x: number; y: number }
      expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(RINGS.module - 1e-6)
    }
  })

  it('puts every level on its own ring in the mind map, each area inside its domain’s share', () => {
    const t = orbitTargets(nodes, 'mind')
    const r = (id: string) => {
      const p = t.get(id) as { x: number; y: number }
      return Math.hypot(p.x, p.y)
    }
    expect(r('c:x')).toBeCloseTo(RINGS.cluster)
    expect(r('p1')).toBeGreaterThanOrEqual(RINGS.part)
    const domain = angleOf(t.get('m:a') as { x: number; y: number })
    // inside its domain's share of the circle, round the domain
    const width = domainShares([3, 0, 0], 'mind')[0].width
    for (const id of ['c:x', 'c:y']) {
      const diff = angleOf(t.get(id) as { x: number; y: number }) - domain
      expect(Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff)))).toBeLessThan(width / 2)
    }
  })

  it('leaves the parts to the other forces in the organic layout', () => {
    expect(orbitTargets(nodes, 'organic').has('p1')).toBe(false)
  })
})

describe('orbitForce', () => {
  it('draws a node toward its target, and leaves a pinned one where it is', () => {
    const moving = nodes.map((x) => ({ ...x, x: 50, y: 50, vx: 0, vy: 0 }))
    moving[1].fx = 50
    // the graph library writes null for a node it has not pinned
    ;(moving[0] as { fx?: number | null }).fx = null
    const force = orbitForce('organic')
    force.initialize(moving)
    force(1)
    // the root is held at the middle; a pinned domain stays where it is
    expect(moving[0]).toMatchObject({ fx: 0, fy: 0 })
    expect(moving[1].vx).toBe(0)
    expect(moving[2].vx).not.toBe(0)
  })
})
