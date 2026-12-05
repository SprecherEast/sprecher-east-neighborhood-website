import { describe, expect, it } from 'vitest'

import { settledOpening } from './openingSettled.testkit'
import { anchorOf } from './spec'

const degrees = (rad: number) => (rad * 180) / Math.PI
const apart = (a: number, b: number) =>
  Math.abs(degrees(Math.atan2(Math.sin(a - b), Math.cos(a - b))))

describe('the real map, settled as it opens (default layers)', () => {
  const { nodes } = settledOpening()
  const centre = nodes.find((n) => n.level === 'root')
  const domains = nodes.filter((n) => n.level === 'module')
  const angle = (n: { x?: number; y?: number }) =>
    Math.atan2((n.y ?? 0) - (centre?.y ?? 0), (n.x ?? 0) - (centre?.x ?? 0))

  it('puts each domain within 25 degrees of its anchor angle, seen from the centre', () => {
    domains.forEach((d, i) =>
      expect(apart(angle(d), anchorOf(i, domains.length).angle), d.label).toBeLessThan(25),
    )
  })

  it('spreads the domains round the centre, no two closer than 60% of an even spacing', () => {
    const least = (0.6 * 360) / domains.length
    for (let i = 0; i < domains.length; i++)
      for (let j = i + 1; j < domains.length; j++)
        expect(
          apart(angle(domains[i]), angle(domains[j])),
          `${domains[i].label} ${domains[j].label}`,
        ).toBeGreaterThan(least)
  })
})
