import { describe, expect, it } from 'vitest'

import { settle } from './layoutSim.testkit'
import { domainShares, RINGS } from './orbits'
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

  it('spreads the areas round the whole circle on Expand all, no half left empty', () => {
    const { nodes } = settle('organic')
    const angles = nodes
      .filter((n) => n.level === 'cluster')
      .map((n) => Math.atan2(n.y ?? 0, n.x ?? 0))
      .sort((a, b) => a - b)
    const gaps = angles.map((a, i) =>
      i === 0 ? a + 2 * Math.PI - angles[angles.length - 1] : a - angles[i - 1],
    )
    // the domains stand evenly, so a domain of one area leaves some air beside it, never half the circle
    expect(Math.max(...gaps) / Math.PI).toBeLessThan(0.45)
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
})
