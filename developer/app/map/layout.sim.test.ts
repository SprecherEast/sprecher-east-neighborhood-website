import { describe, expect, it } from 'vitest'

import { graph, settle, settleFrom } from './layoutSim.testkit'
import type { Level, ViewNode } from './view'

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

describe('the domains’ anchors, settled', () => {
  it('stand evenly round the centre in the organic layout, though one domain holds most of the areas', () => {
    const { nodes } = settle('organic')
    const angles = nodes
      .filter((n) => n.level === 'module')
      .map((d) => Math.atan2(d.y ?? 0, d.x ?? 0))
      .sort((a, b) => a - b)
    const gaps = angles.map((a, i) =>
      i === 0 ? a + 2 * Math.PI - angles[angles.length - 1] : a - angles[i - 1],
    )
    for (const gap of gaps) expect(Math.abs(gap - Math.PI / 2)).toBeLessThan(0.1)
  })

  it('keeps each domain’s areas round their own domain, the largest domain’s in the widest arc, in the mind map', () => {
    const { nodes } = settle('mind')
    const arc = (module: string) => {
      const angles = nodes
        .filter((n) => n.level === 'cluster' && n.module === module)
        .map((n) => Math.atan2(n.y ?? 0, n.x ?? 0))
      // measured round the circle from the first, so a wrap at the back does not count as wide
      const base = angles[0]
      const rel = angles.map((a) => Math.atan2(Math.sin(a - base), Math.cos(a - base)))
      return Math.max(...rel) - Math.min(...rel)
    }
    expect(arc('platform')).toBeGreaterThan(arc('site') * 0.9)
    expect(arc('site')).toBeGreaterThan(arc('tools'))
  })
})

describe('layout switch', () => {
  it('carries the nodes from the organic places to the mind map’s over a few frames', () => {
    const made = graph()
    const first = settle('organic', made)
    const organic = first.nodes.map((n) => ({ x: n.x ?? 0, y: n.y ?? 0 }))
    const moved = settleFrom('mind', made, 6)
    const area = made.nodes.findIndex((n) => n.id === 'c:site0')
    const after = made.nodes[area]
    const goal = settleFrom('mind', graph(), 300).nodes.find((n) => n.id === 'c:site0') as ViewNode
    // a few frames in, the area is neither where it was nor yet at its place
    const travelled = Math.hypot((after.x ?? 0) - organic[area].x, (after.y ?? 0) - organic[area].y)
    const left = Math.hypot((after.x ?? 0) - (goal.x ?? 0), (after.y ?? 0) - (goal.y ?? 0))
    expect(moved.nodes).toBe(made.nodes)
    expect(travelled).toBeGreaterThan(0)
    expect(left).toBeGreaterThan(5)
  })
})
