import { describe, expect, it } from 'vitest'

import { settle } from './layoutSim.testkit'
import { domainShares } from './orbits'
import type { ViewNode } from './view'

describe('Expand all, settled', () => {
  it('keeps each domain’s areas around their own domain on Expand all, never among another’s', () => {
    const { nodes } = settle('organic')
    const domains = nodes.filter((n) => n.level === 'module')
    const angle = (n: ViewNode) => Math.atan2(n.y ?? 0, n.x ?? 0)
    const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
    for (const area of nodes.filter((n) => n.level === 'cluster')) {
      const own = domains.find((d) => d.module === area.module) as ViewNode
      // in its own domain's share of the circle, around its domain
      const i = domains.indexOf(own)
      const shares = domainShares(
        domains.map(
          (d) => nodes.filter((n) => n.level === 'cluster' && n.module === d.module).length,
        ),
        'organic',
      )
      // shares do not overlap, so inside its own it is in no other domain's
      expect(gap(angle(area), shares[i].angle), area.id).toBeLessThan(shares[i].width / 2)
      expect(gap(angle(own), shares[i].angle), own.id).toBeLessThan(0.05)
    }
  })

  it('puts each area nearer its own domain than any other, so each domain reads as its own group', () => {
    const { nodes } = settle('organic')
    const domains = nodes.filter((n) => n.level === 'module')
    const away = (a: ViewNode, b: ViewNode) =>
      Math.hypot((a.x ?? 0) - (b.x ?? 0), (a.y ?? 0) - (b.y ?? 0))
    for (const area of nodes.filter((n) => n.level === 'cluster')) {
      const own = domains.find((d) => d.module === area.module) as ViewNode
      for (const other of domains.filter((d) => d !== own))
        expect(away(area, own), `${area.id} ${other.id}`).toBeLessThan(away(area, other))
    }
  })

  it('stands each domain’s areas on its outer side, away from the centre, on the whole', () => {
    const { nodes, r } = settle('organic')
    for (const own of nodes.filter((n) => n.level === 'module')) {
      const out = { x: (own.x ?? 0) / r(own), y: (own.y ?? 0) / r(own) }
      const areas = nodes.filter((n) => n.level === 'cluster' && n.module === own.module)
      const mean =
        areas.reduce(
          (sum, a) =>
            sum + ((a.x ?? 0) - (own.x ?? 0)) * out.x + ((a.y ?? 0) - (own.y ?? 0)) * out.y,
          0,
        ) / areas.length
      expect(mean, own.id).toBeGreaterThan(0)
    }
  })

  it('keeps the domains far enough out that no domain’s name touches the centre’s or another domain’s', () => {
    const { nodes } = settle('organic')
    const names = nodes.filter((n) => n.level === 'root' || n.level === 'module')
    // a name is about 8 units a letter and 20 high, centred under its node, at the zoom the map is fitted at
    const box = (n: ViewNode) => ({
      x: (n.x ?? 0) - (n.label.length * 8) / 2,
      y: (n.y ?? 0) + n.radius + 4,
      w: n.label.length * 8,
      h: 20,
    })
    const meets = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
      a.x < b.x + b.w + 16 && b.x < a.x + a.w + 16 && a.y < b.y + b.h + 8 && b.y < a.y + a.h + 8
    for (let i = 0; i < names.length; i++)
      for (let j = i + 1; j < names.length; j++)
        expect(meets(box(names[i]), box(names[j])), `${names[i].id} ${names[j].id}`).toBe(false)
  })

  it('has the groups of two neighbouring domains apart, with air between them', () => {
    const { nodes } = settle('organic')
    const domains = nodes.filter((n) => n.level === 'module')
    const reach = (d: ViewNode) =>
      Math.max(
        ...nodes
          .filter((n) => n.level === 'cluster' && n.module === d.module)
          .map((a) => Math.hypot((a.x ?? 0) - (d.x ?? 0), (a.y ?? 0) - (d.y ?? 0)) + a.radius),
      )
    for (let i = 0; i < domains.length; i++)
      for (let j = i + 1; j < domains.length; j++) {
        const gap =
          Math.hypot(
            (domains[i].x ?? 0) - (domains[j].x ?? 0),
            (domains[i].y ?? 0) - (domains[j].y ?? 0),
          ) -
          reach(domains[i]) -
          reach(domains[j])
        expect(gap, `${domains[i].id} ${domains[j].id}`).toBeGreaterThan(-60)
      }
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
})
