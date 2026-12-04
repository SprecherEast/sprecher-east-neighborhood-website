import { forceLink, forceSimulation } from 'd3-force-3d'
import { describe, expect, it } from 'vitest'

import { carryPositions } from './carry'
import { configureForces, type ForceHost } from './forces'
import { anchorOf, ringsOf, OPENING_TICKS } from './spec'
import { PHYSICS, REST_TICKS } from './graphTypes'
import type { Level, ViewLink, ViewNode } from './view'

/** An opening like the real one: the centre and four domains open, their areas closed, relationships between them. */
function opening() {
  const n = (
    id: string,
    level: Level,
    module = '',
    cluster = '',
    size = 1,
    radius = 13,
  ): ViewNode => ({
    id,
    level,
    part: -1,
    cluster,
    module,
    group: id,
    label: id,
    kind: 'area',
    tone: 0,
    size,
    collapsed: level === 'cluster',
    radius,
  })
  const nodes = [n('root', 'root', '', '', 4, 30)]
  const links: ViewLink[] = []
  const tree = (a: string, b: string) =>
    links.push({ key: `${a}|${b}`, source: a, target: b, layer: 'structure', count: 1, tree: true })
  const counts: Record<string, number> = { site: 10, platform: 13, work: 1, tools: 2 }
  for (const [d, count] of Object.entries(counts)) {
    nodes.push(n(`m:${d}`, 'module', d, '', count, 22))
    tree('root', `m:${d}`)
    for (let i = 0; i < count; i++) {
      nodes.push(n(`c:${d}${i}`, 'cluster', d, `${d}${i}`, 9, 13))
      tree(`m:${d}`, `c:${d}${i}`)
    }
  }
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 13; j++)
      links.push({
        key: `x${i}|${j}`,
        source: `c:site${i}`,
        target: `c:platform${j}`,
        layer: 'code',
        count: 8,
      })
  return { nodes, links }
}

function run(layout: 'organic' | 'mind', ticks: number) {
  const { nodes, links } = opening()
  // the places new nodes start at (`carry.ts`)
  carryPositions(new Map(), nodes, links)
  const sim = forceSimulation(nodes, 2)
    .velocityDecay(PHYSICS.velocityDecay)
    .alphaDecay(PHYSICS.alphaDecay)
    .stop()
  sim.force(
    'link',
    (forceLink(links) as { id: (fn: (d: ViewNode) => string) => unknown }).id((d) => d.id),
  )
  const host: ForceHost = {
    d3Force: (name, ...force) => {
      if (force.length > 0) sim.force(name, force[0] ?? null)
      return (sim as unknown as { force(name: string): unknown }).force(name)
    },
  }
  configureForces(host, layout)
  ;(sim as unknown as { alphaMin(v: number): void }).alphaMin(PHYSICS.alphaMin)
  sim.tick(ticks)
  return nodes
}

describe('the settled opening', () => {
  const nodes = run('organic', OPENING_TICKS + REST_TICKS)
  const at = (id: string) => nodes.find((n) => n.id === id) as ViewNode

  it('keeps every domain in its own quarter of the circle, near its anchor angle', () => {
    ;['site', 'platform', 'work', 'tools'].forEach((d, i) => {
      const home = anchorOf(i, 4)
      const got = Math.atan2(
        ((at(`m:${d}`).y ?? 0) - (at('root').y ?? 0)) / 300,
        ((at(`m:${d}`).x ?? 0) - (at('root').x ?? 0)) / 380,
      )
      const diff = Math.abs(Math.atan2(Math.sin(got - home.angle), Math.cos(got - home.angle)))
      expect(diff, d).toBeLessThan(Math.PI / 4)
    })
  })

  it('keeps every area clear of the others and of the domains', () => {
    for (const a of nodes)
      for (const b of nodes)
        if (a.id < b.id) {
          const d = Math.hypot((a.x ?? 0) - (b.x ?? 0), (a.y ?? 0) - (b.y ?? 0))
          expect(d, `${a.id} ${b.id}`).toBeGreaterThan((a.radius + b.radius) * 0.7)
        }
  })
})

describe('the settled radial layout', () => {
  const nodes = run('mind', OPENING_TICKS + REST_TICKS)
  it('holds each level near its ring', () => {
    const rings = ringsOf(nodes.filter((n) => n.level === 'cluster').length)
    const mean = (level: string) => {
      const ofLevel = nodes.filter((n) => n.level === level)
      return ofLevel.reduce((s, n) => s + Math.hypot(n.x ?? 0, n.y ?? 0), 0) / ofLevel.length
    }
    expect(mean('module')).toBeGreaterThan(rings[1] * 0.85)
    expect(mean('module')).toBeLessThan(rings[1] * 1.15)
    expect(mean('cluster')).toBeGreaterThan(rings[2] * 0.85)
    expect(mean('cluster')).toBeLessThan(rings[2] * 1.15)
  })
})
