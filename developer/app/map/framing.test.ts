import { describe, expect, it } from 'vitest'

import { framedNodes, NEAREST_FRAMED } from './framing'
import type { ViewNode } from './view'

const n = (id: string, level: ViewNode['level'], cluster = '', collapsed = false) =>
  ({ id, level, cluster, module: 'site', collapsed, part: level === 'part' ? 1 : -1 }) as ViewNode

describe('framedNodes', () => {
  const nodes = [
    n('root', 'root'),
    n('m:site', 'module'),
    n('c:contact', 'cluster', 'contact'),
    n('p1', 'part', 'contact'),
    n('p2', 'part', 'contact'),
    n('c:news', 'cluster', 'news', true),
  ]
  const focus = {
    nodes: new Set(['c:contact', 'p1', 'p2', 'm:site', 'c:news']),
    links: new Set<string>(),
  }

  it('frames an open area with its own parts and its domain, close up, so its parts have room and the domain its name', () => {
    const f = framedNodes(nodes, focus, 'c:contact')
    expect([...f.ids].sort()).toEqual(['c:contact', 'm:site', 'p1', 'p2'])
    expect(f.close).toBe(true)
  })

  it('frames a part with its direct neighbours, close up', () => {
    const f = framedNodes(nodes, { nodes: new Set(['p1', 'p2']), links: new Set() }, 'p1')
    expect([...f.ids].sort()).toEqual(['p1', 'p2'])
    expect(f.close).toBe(true)
  })

  it('frames a closed hub with what it is joined to, at the overview zoom', () => {
    const f = framedNodes(
      nodes,
      { nodes: new Set(['m:site', 'c:news']), links: new Set() },
      'm:site',
    )
    expect([...f.ids].sort()).toEqual(['c:news', 'm:site'])
    expect(f.close).toBe(false)
  })

  it('frames a node alone when nothing around it is lit', () => {
    expect([...framedNodes(nodes, null, 'p2').ids]).toEqual(['p2'])
  })

  it('frames the whole map when the root is picked, so Expand all with the root picked shows everything', () => {
    const f = framedNodes(nodes, { nodes: new Set(['root', 'm:site']), links: new Set() }, 'root')
    expect(f.ids.size).toBe(nodes.length)
    expect(f.close).toBe(false)
  })
})

describe('framedNodes with many neighbours', () => {
  it('frames the part with only its nearest couple of dozen neighbours', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      ...n(`q${i}`, 'part', 'big'),
      x: 100 + i * 10,
      y: 0,
    }))
    const hub = { ...n('p0', 'part', 'big'), x: 100, y: 0 }
    const all = [hub, ...many]
    const lit = { nodes: new Set(all.map((x) => x.id)), links: new Set<string>() }
    const f = framedNodes(all, lit, 'p0')
    expect(f.ids.size).toBe(NEAREST_FRAMED + 1)
    expect(f.ids.has('p0')).toBe(true)
    expect(f.ids.has('q0')).toBe(true)
    expect(f.ids.has('q59')).toBe(false)
  })
})
