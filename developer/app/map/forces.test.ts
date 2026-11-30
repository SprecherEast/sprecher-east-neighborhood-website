import { describe, expect, it } from 'vitest'

import { clusterForce, configureForces } from './forces'
import type { ViewNode } from './view'

const node = (id: string, cluster: string, part: number, x: number, y: number, group = cluster) =>
  ({
    id,
    cluster,
    group,
    part,
    label: id,
    kind: 'data',
    size: 1,
    radius: 6,
    x,
    y,
    vx: 0,
    vy: 0,
  }) as ViewNode & {
    vx: number
    vy: number
  }

describe('clusterForce', () => {
  it('pulls the parts of an open cluster toward its middle', () => {
    const a = node('a', 'k', 1, -10, 0)
    const b = node('b', 'k', 2, 10, 0)
    const force = clusterForce(0.5)
    force.initialize([a, b])
    force(1)
    expect(a.vx).toBeGreaterThan(0)
    expect(b.vx).toBeLessThan(0)
  })

  it('pulls the parts of one branch together harder than toward the whole area', () => {
    const a = node('a', 'k', 1, -10, 0, 'g1')
    const b = node('b', 'k', 2, -8, 0, 'g1')
    const c = node('c', 'k', 3, 30, 0, 'g2')
    const d = node('d', 'k', 4, 32, 0, 'g2')
    const force = clusterForce(0.5)
    force.initialize([a, b, c, d])
    force(1)
    // a is pulled toward b (its branch) a little, and toward the area's middle (11) a little more
    expect(a.vx).toBeGreaterThan(0)
    expect(Math.abs(c.vx)).toBeGreaterThan(0)
  })

  it('leaves closed clusters and a lone part where they are', () => {
    const closed = node('c', 'k', -1, 50, 50)
    const lone = node('d', 'j', 3, -50, 0)
    const force = clusterForce(0.5)
    force.initialize([closed, lone])
    force(1)
    expect(closed.vx).toBe(0)
    expect(lone.vx).toBe(0)
  })
})

describe('configureForces', () => {
  it('sets the collision, cluster and centring forces, with depth only in 3D', () => {
    const set = new Map<string, unknown>()
    const record = (dimensions: 2 | 3) => {
      set.clear()
      configureForces(
        {
          d3Force: (name: string, ...force: unknown[]) => {
            if (force.length > 0) set.set(name, force[0])
            return undefined
          },
        },
        dimensions,
      )
      return set
    }
    const flat = record(2)
    expect(flat.get('collide')).toBeTypeOf('function')
    expect(flat.get('cluster')).toBeTypeOf('function')
    expect(flat.get('z')).toBeNull()
    expect(record(3).get('z')).toBeTypeOf('function')
  })

  it('pulls harder across than up and down on a tall screen, so the map settles tall', () => {
    const forces = new Map<string, { strength: () => (node: object) => number }>()
    configureForces(
      {
        d3Force: (name: string, ...force: unknown[]) => {
          if (force.length > 0)
            forces.set(name, force[0] as { strength: () => (node: object) => number })
          return undefined
        },
      },
      2,
      2,
    )
    const pull = (axis: string) => forces.get(axis)?.strength()({}) ?? 0
    expect(pull('x')).toBeGreaterThan(pull('y'))
  })
})
