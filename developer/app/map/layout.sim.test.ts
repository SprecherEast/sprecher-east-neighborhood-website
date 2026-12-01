import { forceCenter, forceLink, forceManyBody, forceSimulation } from 'd3-force-3d'
import { describe, expect, it } from 'vitest'

import { configureForces, type ForceHost } from './forces'
import { RINGS } from './orbits'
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
  // relationships between areas of different domains, as heavy as the real map's (nearly a thousand between the
  // site's modules and the platform), which pull them toward each other
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 13; j++)
      links.push({
        key: `x${i}|${j}`,
        source: `c:site${i}`,
        target: `c:platform${j}`,
        layer: 'code',
        count: 8,
      })
  // and within a domain, which pull its areas together
  for (let i = 1; i < 13; i++)
    links.push({
      key: `w${i}`,
      source: `c:platform0`,
      target: `c:platform${i}`,
      layer: 'code',
      count: 20,
    })
  return { nodes, links }
}

function settle(layout: 'organic' | 'mind', made = graph()) {
  const { nodes, links } = made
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

  it('keeps each domain’s areas around their own domain on Expand all, never among another’s', () => {
    const { nodes } = settle('organic')
    const domains = nodes.filter((n) => n.level === 'module')
    const angle = (n: ViewNode) => Math.atan2(n.y ?? 0, n.x ?? 0)
    const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
    for (const area of nodes.filter((n) => n.level === 'cluster')) {
      const own = domains.find((d) => d.module === area.module) as ViewNode
      // in its own domain's share of the circle (a quarter each here), nearer its domain than any other's angle
      expect(gap(angle(area), angle(own)), area.id).toBeLessThan(Math.PI / 4)
      for (const other of domains.filter((d) => d !== own))
        expect(gap(angle(area), angle(own)), area.id).toBeLessThan(gap(angle(area), angle(other)))
    }
  })

  it('sets the areas out on their own ring on Expand all, not drawn in toward their domain', () => {
    const { nodes, r } = settle('organic')
    for (const area of nodes.filter((n) => n.level === 'cluster'))
      expect(r(area), area.id).toBeGreaterThan(RINGS.cluster * 0.9)
  })

  it('gives every area room for its count badge on Expand all, so no two badges meet', () => {
    const { nodes } = settle('organic')
    const areas = nodes.filter((n) => n.level === 'cluster')
    for (let a = 0; a < areas.length; a++)
      for (let b = a + 1; b < areas.length; b++) {
        const d = Math.hypot(
          (areas[a].x ?? 0) - (areas[b].x ?? 0),
          (areas[a].y ?? 0) - (areas[b].y ?? 0),
        )
        expect(d, `${areas[a].id} ${areas[b].id}`).toBeGreaterThan(
          areas[a].radius + areas[b].radius + 24,
        )
      }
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

/** The same drill-down with one area of the largest domain opened: 24 parts in four groups, as Contact has. */
function withOpenArea() {
  const made = graph()
  const hub = made.nodes.find((n) => n.id === 'c:site3') as ViewNode
  hub.collapsed = false
  const groups: [string, number][] = [
    ['content', 11],
    ['rules', 8],
    ['jobs', 3],
    ['branch', 2],
  ]
  let i = 0
  for (const [group, count] of groups)
    for (let j = 0; j < count; j++, i++) {
      const id = `p${i}`
      made.nodes.push({
        ...hub,
        id,
        level: 'part',
        part: i,
        group,
        label: id,
        size: 1,
        collapsed: false,
        radius: 4 + (i % 3),
      })
      made.links.push({
        key: `t${i}`,
        source: 'c:site3',
        target: id,
        layer: 'structure',
        count: 1,
        tree: true,
      })
      if (j > 0)
        made.links.push({ key: `r${i}`, source: id, target: `p${i - 1}`, layer: 'data', count: 1 })
    }
  return made
}

describe('an open area', () => {
  const { nodes, r } = settle('organic', withOpenArea())
  const hub = nodes.find((n) => n.id === 'c:site3') as ViewNode
  const parts = nodes.filter((n) => n.level === 'part')
  const middle = (of: ViewNode[]) => ({
    x: of.reduce((s, n) => s + (n.x ?? 0), 0) / of.length,
    y: of.reduce((s, n) => s + (n.y ?? 0), 0) / of.length,
  })
  const reach = (of: ViewNode[]) => {
    const m = middle(of)
    return Math.max(...of.map((n) => Math.hypot((n.x ?? 0) - m.x, (n.y ?? 0) - m.y) + n.radius))
  }

  it('spreads outward from its area, away from the root, into the free room', () => {
    const m = middle(parts)
    expect(Math.hypot(m.x, m.y)).toBeGreaterThan(r(hub) + 30)
  })

  it('gives every part room for itself, so no dot sits on another', () => {
    for (let a = 0; a < parts.length; a++)
      for (let b = a + 1; b < parts.length; b++) {
        const d = Math.hypot(
          (parts[a].x ?? 0) - (parts[b].x ?? 0),
          (parts[a].y ?? 0) - (parts[b].y ?? 0),
        )
        expect(d).toBeGreaterThan(parts[a].radius + parts[b].radius + 8)
      }
  })

  it('sets its groups apart with room between them for their names', () => {
    const byGroup = new Map<string, ViewNode[]>()
    for (const p of parts) byGroup.set(p.group, [...(byGroup.get(p.group) ?? []), p])
    const list = [...byGroup.values()]
    for (let a = 0; a < list.length; a++)
      for (let b = a + 1; b < list.length; b++) {
        const [ma, mb] = [middle(list[a]), middle(list[b])]
        expect(Math.hypot(ma.x - mb.x, ma.y - mb.y)).toBeGreaterThan(
          reach(list[a]) + reach(list[b]) + 12,
        )
      }
  })

  it('keeps the other areas out of its groups', () => {
    const byGroup = new Map<string, ViewNode[]>()
    for (const p of parts) byGroup.set(p.group, [...(byGroup.get(p.group) ?? []), p])
    for (const members of byGroup.values()) {
      const m = middle(members)
      for (const area of nodes.filter((n) => n.level === 'cluster' && n.id !== hub.id))
        expect(Math.hypot((area.x ?? 0) - m.x, (area.y ?? 0) - m.y)).toBeGreaterThan(reach(members))
    }
  })
})
