import { forceCenter, forceLink, forceManyBody, forceSimulation } from 'd3-force-3d'
import { describe, expect, it } from 'vitest'

import { configureForces, type ForceHost } from './forces'
import type { Level, ViewLink, ViewNode } from './view'

/** A drill-down like the real one opened all the way to the areas: four domains, one with most of the areas. */
function graph() {
  const n = (id: string, level: Level, module = '', cluster = '', radius = 8): ViewNode => ({
    id,
    level,
    part: -1,
    cluster,
    module,
    group: id,
    label: id,
    kind: 'area',
    tone: 0,
    size: 9,
    collapsed: true,
    radius,
  })
  const nodes: ViewNode[] = [n('root', 'root', '', '', 18)]
  const links: ViewLink[] = []
  const sizes: Record<string, number> = { site: 10, platform: 13, work: 1, tools: 2 }
  for (const [d, count] of Object.entries(sizes)) {
    nodes.push(n(`m:${d}`, 'module', d, '', 13))
    links.push({
      key: `root|m:${d}`,
      source: 'root',
      target: `m:${d}`,
      layer: 'structure',
      count: 1,
      tree: true,
    })
    for (let i = 0; i < count; i++) {
      nodes.push(n(`c:${d}${i}`, 'cluster', d, `${d}${i}`, 6 + (i % 5) * 4))
      links.push({
        key: `m|${d}${i}`,
        source: `m:${d}`,
        target: `c:${d}${i}`,
        layer: 'structure',
        count: 1,
        tree: true,
      })
    }
  }
  // relationships between areas of different domains, which pull them toward each other
  for (let i = 0; i < 20; i++)
    links.push({
      key: `x${i}`,
      source: `c:site${i % 10}`,
      target: `c:platform${i % 13}`,
      layer: 'code',
      count: 6,
    })
  return { nodes, links }
}

function settle(layout: 'organic' | 'mind') {
  const { nodes, links } = graph()
  nodes.forEach((node, i) => Object.assign(node, { x: Math.cos(i) * 50, y: Math.sin(i) * 50 }))
  const sim = forceSimulation(nodes, 2).velocityDecay(0.32).stop()
  sim.force('charge', forceManyBody())
  // what the graph library sets up itself, which the map's forces must undo where it disturbs them
  sim.force('center', forceCenter())
  sim.force(
    'link',
    (forceLink(links) as { id: (fn: (n: ViewNode) => string) => unknown }).id((d) => d.id),
  )
  const host: ForceHost = {
    d3Force: (name, ...force) => {
      if (force.length > 0) {
        sim.force(name, force[0] ?? null)
        return undefined
      }
      return (sim as unknown as { force(name: string): unknown }).force(name)
    },
  }
  configureForces(host, 2, 1, layout)
  sim.tick(300)
  const r = (node: ViewNode) => Math.hypot(node.x ?? 0, node.y ?? 0)
  return { nodes, r }
}

describe('the settled layout', () => {
  it('holds the root at the middle with the domains a balanced star around it', () => {
    const { nodes, r } = settle('organic')
    const root = nodes[0]
    expect(Math.hypot(root.x ?? 0, root.y ?? 0)).toBeLessThan(1)
    const domains = nodes.filter((n) => n.level === 'module')
    const radii = domains.map(r)
    expect(Math.max(...radii) / Math.min(...radii)).toBeLessThan(1.3)
    const angles = domains.map((d) => Math.atan2(d.y ?? 0, d.x ?? 0)).sort((a, b) => a - b)
    const gaps = angles.map((a, i) =>
      i === 0 ? a + 2 * Math.PI - angles[angles.length - 1] : a - angles[i - 1],
    )
    for (const gap of gaps) expect(gap).toBeGreaterThan(Math.PI / 4)
  })

  it('puts every level on its own ring in the mind map', () => {
    const { nodes, r } = settle('mind')
    const ring = (level: Level) => nodes.filter((n) => n.level === level).map(r)
    const domains = ring('module')
    const areas = ring('cluster')
    expect(Math.max(...domains) / Math.min(...domains)).toBeLessThan(1.15)
    expect(Math.max(...areas) / Math.min(...areas)).toBeLessThan(1.15)
    expect(Math.min(...areas)).toBeGreaterThan(Math.max(...domains) * 1.5)
  })
})
