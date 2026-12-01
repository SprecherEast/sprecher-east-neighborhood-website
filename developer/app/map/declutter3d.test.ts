import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'

import { declutter3d } from './declutter3d'
import type { ViewNode } from './view'

/** A node with the parts declutter3d reads: a solid body and a name sprite that records what it is told. */
function node(id: string, x: number, y: number, radius: number, priority: number | null) {
  const label = {
    visible: true,
    userData: { priority, required: false },
    scale: { set: () => undefined },
    center: { set: () => undefined },
  }
  const parts = { body: { opacity: 1 }, halo: {}, label, aspect: 3 }
  return {
    id,
    label: id,
    level: 'cluster',
    part: -1,
    radius,
    x,
    y,
    z: 0,
    __threeObj: { userData: { parts } },
  } as unknown as ViewNode & { __threeObj: { userData: { parts: { label: typeof label } } } }
}

describe('declutter3d', () => {
  const camera = new PerspectiveCamera(40, 1, 1, 10000)
  camera.position.set(0, 0, 400)
  camera.lookAt(0, 0, 0)
  camera.updateProjectionMatrix()

  it('hides a name with no clear place rather than laying it over a neighbouring sphere', () => {
    // a small area hemmed in on every side, corners included, by large spheres
    const hemmed = node('c:small', 0, 0, 4, 5_000)
    const ring = Array.from({ length: 12 }, (_, i) =>
      node(
        `c:${i}`,
        Math.cos((i / 12) * Math.PI * 2) * 22,
        Math.sin((i / 12) * Math.PI * 2) * 22,
        16,
        null,
      ),
    )
    declutter3d([hemmed, ...ring], camera, 800, 800)
    expect(hemmed.__threeObj.userData.parts.label.visible).toBe(false)
  })

  it('still shows the selected part’s name, over a sphere if it must', () => {
    const picked = node('p1', 0, 0, 4, 10_000)
    const ring = Array.from({ length: 12 }, (_, i) =>
      node(
        `c:${i}`,
        Math.cos((i / 12) * Math.PI * 2) * 22,
        Math.sin((i / 12) * Math.PI * 2) * 22,
        16,
        null,
      ),
    )
    declutter3d([picked, ...ring], camera, 800, 800)
    expect(picked.__threeObj.userData.parts.label.visible).toBe(true)
  })
})
