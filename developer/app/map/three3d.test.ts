// @vitest-environment jsdom
import { Group, Mesh, MeshPhongMaterial, Sprite } from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Look } from './paint2d'
import type { Palette } from './palette'
import { colour3d, FADED_RADIUS, restyleNode } from './three3d'
import type { ViewNode } from './view'

const area: ViewNode = {
  id: 'c:big',
  part: -1,
  level: 'cluster',
  module: 'site',
  collapsed: true,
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
  palette: { font: 'sans-serif', card: '#000000', foreground: '#ffffff' } as Palette,
  areas: ['#336699'],
  focus,
  selected: focus ? 'other' : null,
})

describe('restyleNode', () => {
  beforeEach(() => {
    // a name is drawn on a canvas, which jsdom has not: one that measures and draws nothing
    const ctx = new Proxy(
      {},
      {
        get: (_, key) => (key === 'measureText' ? () => ({ width: 40 }) : () => undefined),
        set: () => true,
      },
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    )
  })

  it('shrinks a faded area to a small sphere, and gives it its size back once lit again', () => {
    const object = objectFor()
    restyleNode(area, object, look({ nodes: new Set(['other']), links: new Set() }))
    expect(object.children[0].scale.x * area.radius).toBeCloseTo(FADED_RADIUS)
    // the focus is cleared: lit again
    restyleNode({ ...area, part: 3 }, object, look(null))
    expect(object.children[0].scale.x).toBe(1)
  })
})

describe('colour3d', () => {
  const palette = { primary: '#22aa66', highlight: '#ffcc00' } as Palette
  const colours = { palette, areas: ['#336699'] }

  it('keeps the centre in the highlight colour, as before; the flat map draws it in the primary green', () => {
    expect(colour3d({ ...area, level: 'root' }, colours)).toBe('#ffcc00')
  })

  it('draws every other node as the flat map does', () => {
    expect(colour3d(area, colours)).toBe('#336699')
  })
})
