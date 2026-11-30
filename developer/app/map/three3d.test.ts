import { Group, Mesh, MeshPhongMaterial, Sprite } from 'three'
import { describe, expect, it } from 'vitest'

import type { Look } from './paint2d'
import type { Palette } from './palette'
import { FADED_RADIUS, restyleNode } from './three3d'
import type { ViewNode } from './view'

const area: ViewNode = {
  id: 'c:big',
  part: -1,
  cluster: 'big',
  group: 'big',
  label: 'Big',
  kind: 'area',
  tone: 0,
  size: 150,
  radius: 36,
}

function objectFor() {
  const group = new Group()
  const body = new MeshPhongMaterial()
  group.add(new Mesh(undefined, body))
  group.userData.parts = { body, halo: new Sprite(), aspect: 1 }
  return group
}

const look = (focus: Look['focus']): Look => ({
  palette: {} as Palette,
  areas: ['#336699'],
  focus,
  selected: focus ? 'other' : null,
})

describe('restyleNode', () => {
  it('shrinks a faded area to a small sphere, and gives it its size back once lit again', () => {
    const object = objectFor()
    restyleNode(area, object, look({ nodes: new Set(['other']), links: new Set() }), false)
    expect(object.children[0].scale.x * area.radius).toBeCloseTo(FADED_RADIUS)
    // the focus is cleared: lit again (as an unnamed part, since a name is drawn on a canvas the test has not)
    restyleNode({ ...area, part: 3 }, object, look(null), true)
    expect(object.children[0].scale.x).toBe(1)
  })
})
