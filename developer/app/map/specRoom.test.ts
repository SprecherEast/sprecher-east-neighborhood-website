import { describe, expect, it } from 'vitest'

import { anchorOf, restingLength, roomFor } from './spec'
import type { ViewLink, ViewNode } from './view'

const node = (id: string, level: ViewNode['level'], size = 1): ViewNode => ({
  id,
  level,
  part: -1,
  cluster: '',
  module: '',
  group: id,
  label: id,
  kind: 'area',
  tone: 0,
  size,
  collapsed: false,
  radius: 10,
})
const tree = (source: ViewNode, target: ViewNode): ViewLink => ({
  key: `${source.id}|${target.id}`,
  source,
  target,
  layer: 'structure',
  count: 1,
  tree: true,
})

describe('the room the domains keep when there are more than four', () => {
  it('gives each domain the room four had: nothing below four, in proportion above', () => {
    expect([1, 2, 4, 8].map(roomFor)).toEqual([1, 1, 1, 2])
  })

  it('rests the line from the centre to a domain longer, in proportion', () => {
    const domain = node('m:a', 'module')
    expect(restingLength(tree(node('root', 'root', 8), domain))).toBe(500)
    expect(restingLength(tree(node('root', 'root', 2), domain))).toBe(250)
  })

  it('grows the ellipse of the anchors the same way, the first still at the top', () => {
    const [top, right] = [0, 2].map((i) => anchorOf(i, 8))
    expect([top.x, top.y]).toEqual([expect.closeTo(0, 9), -600])
    expect([right.x, right.y]).toEqual([760, expect.closeTo(0, 9)])
    expect(anchorOf(0, 2).y).toBe(-300)
  })
})
