import { describe, expect, it } from 'vitest'

import { isPinned, pinnedCount, togglePin } from './pins'
import type { Level, ViewNode } from './view'

const n = (id: string, level: Level, module = '', cluster = '', x = 0, y = 0): ViewNode => ({
  id,
  level,
  part: level === 'part' ? Number(id.slice(1)) : -1,
  cluster,
  module,
  group: id,
  label: id,
  kind: 'area',
  tone: 0,
  size: 1,
  collapsed: false,
  radius: 6,
  x,
  y,
})
const nodes = () => [
  n('root', 'root'),
  n('m:a', 'module', 'a', '', 100, 0),
  n('c:x', 'cluster', 'a', 'x', 200, 0),
  n('p1', 'part', 'a', 'x', 250, 10),
  n('p2', 'part', 'a', 'x', 250, -10),
  n('c:y', 'cluster', 'a', 'y', 200, 80),
  n('m:b', 'module', 'b', '', -100, 0),
]

describe('pins', () => {
  it('pins a free part where it is and unpins a pinned one', () => {
    const [, , c] = nodes()
    c.x = 5
    c.y = 6
    expect(isPinned(c)).toBe(false)
    expect(togglePin(c)).toBe(true)
    expect(c).toMatchObject({ fx: 5, fy: 6 })
    expect(isPinned(c)).toBe(true)
    expect(togglePin(c)).toBe(false)
    expect(isPinned(c)).toBe(false)
  })

  it('leaves the centre alone: no pin, so nothing to toggle', () => {
    const root = n('root', 'root', '', '', 3, 4)
    expect(togglePin(root)).toBeNull()
    expect(togglePin(root)).toBeNull()
    expect(root.fx).toBeUndefined()
  })

  it('counts a null pin, which the graph library writes, as not pinned', () => {
    const list = nodes()
    ;(list[0] as { fx?: number | null }).fx = null
    list[1].fx = 1
    list[1].fy = 1
    expect(pinnedCount(list)).toBe(1)
  })
})

describe('the root', () => {
  it('is held at the middle by the layout, which is not a pin', () => {
    const [root] = nodes()
    root.fx = 0
    root.fy = 0
    expect(isPinned(root)).toBe(false)
    expect(pinnedCount([root])).toBe(0)
  })
})
