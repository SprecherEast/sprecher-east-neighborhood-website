import { describe, expect, it } from 'vitest'

import { cameraFor } from './fit3d'

const nodes = [
  { x: -50, y: 0, z: 0, radius: 5 },
  { x: 50, y: 0, z: 0, radius: 5 },
]

describe('cameraFor', () => {
  it('looks at the middle of the nodes from the direction it already faces', () => {
    const view = cameraFor(nodes, { x: 0, y: 0, z: 2 }, 40, 1.5, { across: 0.9, up: 0.9 })
    expect(view?.lookAt).toEqual({ x: 0, y: 0, z: 0 })
    expect(view?.position.x).toBeCloseTo(0)
    expect(view?.position.z).toBeGreaterThan(0)
  })

  it('stands further back to leave more room, and closer on a wider view', () => {
    const tight = cameraFor(nodes, { x: 0, y: 0, z: 1 }, 40, 1, { across: 0.9, up: 0.9 })
    const roomy = cameraFor(nodes, { x: 0, y: 0, z: 1 }, 40, 1, { across: 0.5, up: 0.5 })
    expect(roomy?.position.z ?? 0).toBeGreaterThan(tight?.position.z ?? 0)
    // the nodes' half width (55) at that distance fits within the share of the half view
    const d = tight?.position.z ?? 0
    expect(55 / (d * Math.tan((40 * Math.PI) / 360))).toBeLessThanOrEqual(0.9)
  })

  it('gives up with nothing to show', () => {
    expect(cameraFor([], { x: 0, y: 0, z: 1 }, 40, 1, { across: 1, up: 1 })).toBeNull()
  })
})
