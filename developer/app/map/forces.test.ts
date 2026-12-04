import { describe, expect, it } from 'vitest'

import { clusterForce, GROUP_GAP, GROUP_SPREAD } from './clusterForce'
import { configureForces, restingLength } from './forces'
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

  it('sets the groups of an open area apart, so they read as groups rather than one mixed field', () => {
    // two groups of four, starting mixed together
    const parts = Array.from({ length: 8 }, (_, i) =>
      node(`n${i}`, 'k', i, i * 2, i % 3, i % 2 ? 'g1' : 'g2'),
    )
    const force = clusterForce()
    force.initialize(parts)
    for (let step = 0; step < 300; step++) {
      force(1)
      for (const p of parts) {
        p.x = (p.x ?? 0) + p.vx
        p.y = (p.y ?? 0) + p.vy
        p.vx *= 0.6
        p.vy *= 0.6
      }
    }
    const middle = (g: string) => {
      const ps = parts.filter((p) => p.group === g)
      return {
        x: ps.reduce((s, p) => s + (p.x ?? 0), 0) / ps.length,
        y: ps.reduce((s, p) => s + (p.y ?? 0), 0) / ps.length,
      }
    }
    const [a, b] = [middle('g1'), middle('g2')]
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * GROUP_SPREAD * 2 + GROUP_GAP - 1)
  })

  it('moves a closed area out of an open one, so the groups keep their room', () => {
    const parts = [node('a', 'k', 1, -40, 0), node('b', 'k', 2, 40, 0)]
    const inside = node('c:j', 'j', -1, 10, 0)
    const force = clusterForce()
    force.initialize([...parts, inside])
    force(1)
    expect(inside.vx).toBeGreaterThan(0)
    const outside = node('c:m', 'm', -1, 400, 0)
    force.initialize([...parts, outside])
    force(1)
    expect(outside.vx).toBe(0)
  })

  it('leaves a closed cluster outside every open one, and a lone part, where they are', () => {
    const closed = node('c', 'k', -1, 50, 50)
    const lone = node('d', 'j', 3, -50, 0)
    // a lone part is an open area of one: nothing is kept out of it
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
    const pull = (axis: string) => forces.get(axis)?.strength()({ level: 'part' }) ?? 0
    expect(pull('x')).toBeGreaterThan(pull('y'))
  })

  it('shapes the 3D layout to the screen only a little, since the reader turns it', () => {
    const ratio = (dimensions: 2 | 3) => {
      const forces = new Map<string, { strength: () => (node: object) => number }>()
      configureForces(
        {
          d3Force: (name: string, ...force: unknown[]) => {
            if (force.length > 0)
              forces.set(name, force[0] as { strength: () => (node: object) => number })
            return undefined
          },
        },
        dimensions,
        2,
      )
      const pull = (axis: string) => forces.get(axis)?.strength()({ level: 'part' }) ?? 0
      return pull('x') / pull('y')
    }
    expect(ratio(3)).toBeGreaterThan(1)
    expect(ratio(3)).toBeLessThan(ratio(2))
  })

  it('sets the orbit force for either layout', () => {
    const set = new Map<string, unknown>()
    const host = {
      d3Force: (name: string, ...force: unknown[]) => {
        if (force.length > 0) set.set(name, force[0])
        return undefined
      },
    }
    configureForces(host, 2, 1, 'mind')
    expect(set.get('orbit')).toBeTypeOf('function')
  })

  it('lets a relationship between domains barely pull, so the star around the root stays balanced', () => {
    let strength: ((l: unknown) => number) | null = null
    const link = {
      distance: () => link,
      strength: (fn: (l: unknown) => number) => {
        strength = fn
        return link
      },
    }
    configureForces({ d3Force: (name: string) => (name === 'link' ? link : undefined) }, 2)
    const domain = (id: string) => ({ ...node(id, '', -1, 0, 0), level: 'module' })
    const area = (id: string) => ({ ...node(id, id, -1, 0, 0), level: 'cluster' })
    const pull = strength as unknown as (l: unknown) => number
    const between = pull({ source: domain('a'), target: domain('b'), count: 8, layer: 'code' })
    const areas = pull({ source: area('a'), target: area('b'), count: 8, layer: 'code' })
    expect(between).toBeLessThan(areas / 5)
  })
})

describe('restingLength', () => {
  const area = (id: string, cluster: string, radius = 10) =>
    ({ id, level: 'cluster', cluster, module: 'm', part: -1, radius, size: 9 }) as ViewNode
  const part = (id: string, cluster: string) =>
    ({ id, level: 'part', cluster, module: 'm', part: 1, radius: 4, size: 1 }) as ViewNode
  const link = (source: ViewNode, target: ViewNode, tree = false) => ({
    key: `${source.id}|${target.id}`,
    source,
    target,
    layer: tree ? 'structure' : 'code',
    count: 1,
    tree,
  })

  it('gives the lines of the drill-down a short length and a loose cross-link a longer one', () => {
    const a = area('c:a', 'a')
    const b = area('c:b', 'b')
    const tree = restingLength(link(a, part('p1', 'a'), true))
    const within = restingLength(link(part('p1', 'a'), part('p2', 'a')))
    const across = restingLength(link(a, b))
    expect(tree).toBeLessThan(across)
    expect(within).toBeLessThan(across)
  })

  it('lengthens a cross-link that stands for more relationships no more than a loose one', () => {
    const a = area('c:a', 'a')
    const b = area('c:b', 'b')
    const loose = { ...link(a, b), count: 1 }
    const heavy = { ...link(a, b), count: 40 }
    expect(restingLength(heavy)).toBeLessThanOrEqual(restingLength(loose))
  })
})
