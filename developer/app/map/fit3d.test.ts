import { describe, expect, it } from 'vitest'

import { cameraFor, MIN_SPAN_3D } from './fit3d'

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

  it('puts the nodes in the middle of the free room when a sheet covers one edge', () => {
    // the free room's middle is half way down the lower half of the view
    const view = cameraFor(nodes, { x: 0, y: 0, z: 1 }, 40, 1, { across: 0.9, up: 0.5 }, 0.5)
    const at = view?.position ?? { x: 0, y: 0, z: 1 }
    const look = view?.lookAt ?? { x: 0, y: 0, z: 0 }
    // the camera still looks straight ahead, raised, so the nodes' middle (the origin) shows below the centre
    expect(look.y).toBeCloseTo(at.y)
    const tan = Math.tan((40 * Math.PI) / 360)
    expect((0 - at.y) / (at.z * tan)).toBeCloseTo(-0.5)
  })

  it('never comes closer than a set span across, so a node alone (the root on a phone) is not drawn huge', () => {
    const alone = cameraFor([{ x: 0, y: 0, z: 0, radius: 18 }], { x: 0, y: 0, z: 1 }, 40, 0.5, {
      across: 0.9,
      up: 0.9,
    })
    const d = alone?.position.z ?? 0
    // the view across, at that distance, is at least the minimum span
    expect(2 * d * Math.tan((40 * Math.PI) / 360) * 0.5).toBeGreaterThanOrEqual(MIN_SPAN_3D * 0.99)
  })

  it('gives up with nothing to show', () => {
    expect(cameraFor([], { x: 0, y: 0, z: 1 }, 40, 1, { across: 1, up: 1 })).toBeNull()
  })
})
