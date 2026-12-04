import { describe, expect, it } from 'vitest'

import { domainShares, orbitForce, orbitTargets } from './orbits'
import { angleOf, n, nodes } from './orbits.testkit'
import type { ViewNode } from './view'

/** A drill-down with uneven branches: domain `a` holds a busy area and a lone one, `b` one small area, `c` none. */
function uneven() {
  const list: ViewNode[] = [
    n('root', 'root'),
    n('m:a', 'module', 'a'),
    n('m:b', 'module', 'b'),
    n('m:c', 'module', 'c'),
    { ...n('c:busy', 'cluster', 'a', 'busy'), collapsed: false },
    { ...n('c:lone', 'cluster', 'a', 'lone'), collapsed: false },
    { ...n('c:small', 'cluster', 'b', 'small'), collapsed: false },
    { ...n('c:empty', 'cluster', 'c', 'empty'), collapsed: true, size: 1 },
  ]
  let i = 0
  const add = (cluster: string, module: string, count: number) => {
    for (let k = 0; k < count; k++) list.push({ ...n(`p${i++}`, 'part', module, cluster), part: i })
  }
  add('busy', 'a', 12)
  add('lone', 'a', 1)
  add('small', 'b', 3)
  return list
}
const at = (t: Map<string, { x: number; y: number }>, id: string) =>
  t.get(id) as { x: number; y: number }
const spread = (angles: number[]) => Math.max(...angles) - Math.min(...angles)

describe('the domains’ anchors', () => {
  it('stand evenly round the centre in the organic layout, however uneven the areas under them', () => {
    const t = orbitTargets(uneven(), 'organic')
    const angles = ['m:a', 'm:b', 'm:c'].map((id) => angleOf(at(t, id)))
    const gap = (a: number, b: number) => (((b - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
    expect(gap(angles[0], angles[1])).toBeCloseTo((2 * Math.PI) / 3)
    expect(gap(angles[1], angles[2])).toBeCloseTo((2 * Math.PI) / 3)
    expect(gap(angles[2], angles[0])).toBeCloseTo((2 * Math.PI) / 3)
  })

  it('give a domain’s areas the room round their own anchor in the organic layout', () => {
    const t = orbitTargets(uneven(), 'organic')
    const d = angleOf(at(t, 'm:a'))
    for (const id of ['c:busy', 'c:lone']) {
      const diff = Math.atan2(Math.sin(angleOf(at(t, id)) - d), Math.cos(angleOf(at(t, id)) - d))
      expect(Math.abs(diff)).toBeLessThan(Math.PI / 3)
    }
  })
})

describe('domainShares', () => {
  it('splits the circle evenly in the organic layout', () => {
    const s = domainShares([13, 1, 4], 'organic')
    for (const share of s) expect(share.width).toBeCloseTo((2 * Math.PI) / 3)
  })

  it('gives a busier branch a wider share in the mind map, and the shares fill the circle', () => {
    const s = domainShares([30, 2, 8], 'mind')
    expect(s[0].width).toBeGreaterThan(s[2].width)
    expect(s[2].width).toBeGreaterThan(s[1].width)
    expect(s.reduce((sum, x) => sum + x.width, 0)).toBeCloseTo(2 * Math.PI)
    // a branch with next to nothing in it still has room to stand in
    expect(s[1].width).toBeGreaterThan(0.2)
  })
})

describe('the mind map’s branch shares', () => {
  const t = orbitTargets(uneven(), 'mind')

  it('size a domain’s share, and an area’s, by the leaf parts they hold', () => {
    const busy = t.get('p0') as { x: number; y: number }
    const first = angleOf(busy)
    const parts = Array.from({ length: 12 }, (_, i) => angleOf(at(t, `p${i}`)))
    expect(spread(parts)).toBeGreaterThan(0.3)
    // the busy area holds twelve leaves, the lone one a single leaf: its arc is far wider
    const lone = Math.abs(angleOf(at(t, 'c:lone')) - angleOf(at(t, 'c:busy')))
    expect(lone).toBeGreaterThan(0.2)
    expect(first).toBeDefined()
    // the busy domain's areas take more of the circle than the small domain's
    const a = ['c:busy', 'c:lone'].map((id) => angleOf(at(t, id)))
    const b = ['c:small'].map((id) => angleOf(at(t, id)))
    expect(spread([...a, angleOf(at(t, 'p0')), angleOf(at(t, 'p12'))])).toBeGreaterThan(
      spread([...b, angleOf(at(t, 'p13')), angleOf(at(t, 'p15'))]),
    )
  })

  it('never lets two branches cross: no two lines of the tree meet except where they share a node', () => {
    const nodesOf = uneven()
    const parentOf = (x: ViewNode) =>
      x.level === 'part' ? `c:${x.cluster}` : x.level === 'cluster' ? `m:${x.module}` : 'root'
    const segs = nodesOf.filter((x) => x.level !== 'root').map((x) => ({ a: parentOf(x), b: x.id }))
    const ccw = (
      p: { x: number; y: number },
      q: { x: number; y: number },
      r: { x: number; y: number },
    ) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++) {
        const [s, u] = [segs[i], segs[j]]
        if ([s.a, s.b].some((id) => id === u.a || id === u.b)) continue
        const [p1, p2, p3, p4] = [at(t, s.a), at(t, s.b), at(t, u.a), at(t, u.b)]
        const crosses =
          ccw(p1, p2, p3) * ccw(p1, p2, p4) < 0 && ccw(p3, p4, p1) * ccw(p3, p4, p2) < 0
        expect(crosses, `${s.a}-${s.b} with ${u.a}-${u.b}`).toBe(false)
      }
  })
})

describe('orbitForce glide', () => {
  const place = () => nodes.map((x) => ({ ...x, x: 50, y: 50, vx: 0, vy: 0 }))

  it('carries the nodes to their places over the ticks it is given, not at once', () => {
    const moving = place()
    const target = orbitTargets(moving, 'mind')
    const force = orbitForce('mind', { glide: 10 })
    force.initialize(moving)
    const t = target.get('c:x') as { x: number; y: number }
    const from = Math.hypot(t.x - 50, t.y - 50)
    force(1)
    const first = Math.hypot(t.x - (moving[4].x ?? 0), t.y - (moving[4].y ?? 0))
    expect(first).toBeGreaterThan(from * 0.8)
    for (let i = 0; i < 4; i++) force(1)
    const half = Math.hypot(t.x - (moving[4].x ?? 0), t.y - (moving[4].y ?? 0))
    expect(half).toBeLessThan(from * 0.8)
    expect(half).toBeGreaterThan(from * 0.1)
    for (let i = 0; i < 5; i++) force(1)
    expect(moving[4].x).toBeCloseTo(t.x)
    expect(moving[4].y).toBeCloseTo(t.y)
  })

  it('leaves a pinned node where it is while it glides', () => {
    const moving = place()
    moving[1].fx = 50
    const force = orbitForce('mind', { glide: 10 })
    force.initialize(moving)
    for (let i = 0; i < 10; i++) force(1)
    expect(moving[1].x).toBe(50)
  })
})

describe('orbitForce with a pinned hub', () => {
  /** Runs the force with a simple integrator until the nodes settle. */
  function settleWith(
    layout: 'organic' | 'mind',
    pin: (list: (ViewNode & { vx?: number })[]) => void,
  ) {
    const list = nodes.map((x) => ({ ...x, x: 0, y: 0, vx: 0, vy: 0 }))
    const target = orbitTargets(list, layout)
    list.forEach((x) => {
      const t = target.get(x.id)
      if (t) {
        x.x = t.x
        x.y = t.y
      }
    })
    pin(list)
    const force = orbitForce(layout)
    force.initialize(list)
    for (let i = 0; i < 200; i++) {
      force(0.5)
      for (const x of list) {
        if (x.fx !== undefined && x.fx !== null) {
          x.x = x.fx
          x.y = x.fy ?? 0
        } else {
          const v = x as { vx?: number; vy?: number }
          x.x = (x.x ?? 0) + (v.vx ?? 0)
          x.y = (x.y ?? 0) + (v.vy ?? 0)
          // the library's velocity decay
          v.vx = (v.vx ?? 0) * 0.3
          v.vy = (v.vy ?? 0) * 0.3
        }
      }
    }
    return { list, target }
  }
  const find = (list: ViewNode[], id: string) => list.find((x) => x.id === id) as ViewNode

  it('carries what is open under it: the areas keep their places round the hub it was moved to', () => {
    const { list, target } = settleWith('organic', (l) => {
      const hub = find(l, 'm:a')
      const t = target0(l, 'm:a')
      hub.fx = t.x + 120
      hub.fy = t.y - 60
    })
    for (const id of ['c:x', 'c:y']) {
      const t = target.get(id) as { x: number; y: number }
      expect(find(list, id).x).toBeCloseTo(t.x + 120, 0)
      expect(find(list, id).y).toBeCloseTo(t.y - 60, 0)
    }
    // what is not under the hub stays on its own place
    const b = target.get('m:b') as { x: number; y: number }
    expect(find(list, 'm:b').x).toBeCloseTo(b.x, 0)
  })

  it('carries the parts of the mind map too, through the area between', () => {
    const { list, target } = settleWith('mind', (l) => {
      const hub = find(l, 'm:a')
      const t = target0(l, 'm:a', 'mind')
      hub.fx = t.x - 80
      hub.fy = t.y + 40
    })
    const t = target.get('p1') as { x: number; y: number }
    expect(find(list, 'p1').x).toBeCloseTo(t.x - 80, 0)
    expect(find(list, 'p1').y).toBeCloseTo(t.y + 40, 0)
  })

  it('does not take the root’s own hold at the middle for a pin that carries the domains', () => {
    const { list, target } = settleWith('organic', () => undefined)
    const a = target.get('m:a') as { x: number; y: number }
    expect(find(list, 'm:a').x).toBeCloseTo(a.x, 0)
  })
})

const target0 = (list: ViewNode[], id: string, layout: 'organic' | 'mind' = 'organic') =>
  orbitTargets(list, layout).get(id) as { x: number; y: number }

describe('organic anchors on a tall screen', () => {
  it('stand further apart up and down than across, keeping their even order', () => {
    const wide = orbitTargets(uneven(), 'organic')
    const tall = orbitTargets(uneven(), 'organic', { tall: 1.5 })
    const [w, t] = [at(wide, 'm:a'), at(tall, 'm:a')]
    expect(Math.abs(t.y)).toBeGreaterThan(Math.abs(w.y) * 1.4)
    expect(t.x).toBeCloseTo(w.x)
  })
})
