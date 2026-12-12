import { describe, expect, it } from 'vitest'

import { framedNodes, NEAREST_FRAMED } from './framing'
import type { ViewLink, ViewNode } from './view'

const n = (id: string, x = 0): ViewNode => ({ id, x, y: 0 }) as ViewNode
const tree = (source: string, target: string): ViewLink =>
  ({
    key: `${source}|${target}`,
    source,
    target,
    layer: 'structure',
    count: 1,
    tree: true,
  }) as ViewLink
const line = (source: string, target: string): ViewLink =>
  ({ key: `${source}|${target}|code`, source, target, layer: 'code', count: 1 }) as ViewLink

describe('framedNodes', () => {
  const nodes = [n('m:site'), n('c:contact'), n('p1'), n('p2'), n('p3'), n('p4')]
  const links = [
    tree('m:site', 'c:contact'),
    tree('c:contact', 'p1'),
    tree('c:contact', 'p2'),
    line('p1', 'p3'),
    line('p4', 'c:contact'),
  ]

  it('frames an opened node with what it opened alone, not its parent or its other lines', () => {
    // a line to a far node (p4) would pull the whole map into the frame and leave what was opened small
    expect([...framedNodes(nodes, links, 'c:contact')].sort()).toEqual(['c:contact', 'p1', 'p2'])
  })

  it('frames a node that opened nothing with its neighbours along its lines', () => {
    expect([...framedNodes(nodes, links, 'p1')].sort()).toEqual(['p1', 'p3'])
  })

  it('frames a node with no lines alone, and leaves out what is not drawn', () => {
    expect([...framedNodes(nodes, [], 'p2')]).toEqual(['p2'])
    expect([...framedNodes(nodes, [line('p2', 'gone')], 'p2')]).toEqual(['p2'])
  })
})

describe('framedNodes with many neighbours', () => {
  it('keeps the 24 nearest', () => {
    const all = [n('p0', 0), ...Array.from({ length: 40 }, (_, i) => n(`q${i}`, i + 1))]
    const links = all.slice(1).map((o) => line('p0', o.id))
    const ids = framedNodes(all, links, 'p0')
    expect(ids.size).toBe(NEAREST_FRAMED + 1)
    expect(ids.has('q23')).toBe(true)
    expect(ids.has('q24')).toBe(false)
  })
})
