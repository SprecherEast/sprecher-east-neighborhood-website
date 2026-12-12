import { describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { badgeHits, obbOverlaps } from './labelPlace'
import { placeLabels } from './labelPlacing'
import { degreeOf, drawLabels } from './labels2d'
import { badgeCentre, badgeRadius, RING } from './nodeSpec'
import type { Look } from './paint2d'
import { palette } from './paint2d.testkit'
import type { ViewNode } from './view'

const pal = {
  ...palette,
  background: '#101418',
  foreground: '#eeeeee',
} as unknown as typeof palette
const look = (over: Partial<Look> = {}): Look => ({
  palette: pal,
  areas: ['#336699'],
  focus: null,
  selected: null,
  ...over,
})
const node = (
  id: string,
  level: ViewNode['level'],
  x: number,
  over: Partial<ViewNode> = {},
): ViewNode =>
  ({ id, label: id, level, kind: 'ui', x, y: 0, radius: 10, tone: 0, ...over }) as ViewNode
const input = { dim: () => 1, ap: () => 1, degree: () => 0 }
const texts = (ctx: ReturnType<typeof recorder>) =>
  ctx.ops.filter((o) => o.name === 'fillText').map((o) => o.args[0])

describe('drawLabels, to the agreed spec', () => {
  it('centres each name under its node at y + r + 5 / k, level, with a halo 3.5 / k wide in the page’s colour first', () => {
    const ctx = recorder()
    drawLabels(ctx, [node('Cache', 'part', 40, { y: 20 })], 2, look(), input)
    const [halo, fill] = ctx.ops.filter((o) => o.name === 'strokeText' || o.name === 'fillText')
    expect(halo.name).toBe('strokeText')
    expect(halo.args).toEqual(['Cache', 40, 20 + 10 + 2.5])
    expect(halo.lineWidth).toBeCloseTo(3.5 / 2)
    expect(halo.strokeStyle).toBe('rgba(16, 20, 24, 0.9)')
    expect(fill.args).toEqual(['Cache', 40, 32.5])
    expect(ctx.ops.some((o) => o.name === 'rotate')).toBe(false)
  })

  it('sets the selected node’s name below its ring, not touching it', () => {
    const ctx = recorder()
    drawLabels(ctx, [node('Cache', 'part', 40, { y: 20 })], 2, look({ selected: 'Cache' }), input)
    const fill = ctx.ops.find((o) => o.name === 'fillText')
    // the ring is drawn at r + RING.gap, RING.width / sqrt(k) wide: the name starts past it
    expect(fill?.args[2]).toBeCloseTo(20 + 10 + RING.gap + RING.width / Math.sqrt(2) + 2.5)
  })

  it('draws every name with no letter spacing, whatever the canvas had been given', () => {
    const ctx = recorder() as CanvasRenderingContext2D & { letterSpacing: string }
    ctx.letterSpacing = '4px'
    drawLabels(ctx, [node('Cache', 'part', 40), node('Queue', 'part', 400)], 2, look(), input)
    expect(ctx.letterSpacing).toBe('0px')
    expect(ctx.fontKerning).toBe('normal')
    expect(ctx.textRendering).toBe('geometricPrecision')
  })

  it('sets an area’s name nearer its own node than another area’s, and names no node outside the room', () => {
    // B sits just under A: A's name under its node would read as B's, so it goes elsewhere
    const a = node('A', 'cluster', 0, { y: 0, collapsed: true, size: 3, label: 'Alpha area' })
    const b = node('B', 'cluster', 0, { y: 42, collapsed: true, size: 3, label: 'Beta area' })
    const placed = placeLabels([a, b], 2, look(), input, (_n, size, t) => t.length * size * 0.6)
    const boxOf = (id: string) => placed.find((p) => p.node.id === id)?.box
    const box = boxOf('A')
    expect(box).toBeDefined()
    const d = (n: ViewNode) => Math.hypot((box?.cx ?? 0) - (n.x ?? 0), (box?.cy ?? 0) - (n.y ?? 0))
    expect(d(a)).toBeLessThan(d(b))
    const room = { x0: -50, y0: -50, x1: 50, y1: 50 }
    const far = node('Far', 'module', 400)
    const inRoom = placeLabels(
      [far, a],
      2,
      look(),
      { ...input, room },
      (_n, s, t) => t.length * s * 0.6,
    )
    expect(inRoom.map((p) => p.node.id)).not.toContain('Far')
  })

  it('sets an open area’s name on a plate in the page’s colour, drawn before its text, and a closed one’s on none', () => {
    const open = recorder()
    drawLabels(open, [node('Area', 'cluster', 0, { collapsed: false })], 1, look(), input)
    const at = (name: string) => open.ops.findIndex((o) => o.name === name)
    expect(at('roundRect')).toBeGreaterThanOrEqual(0)
    expect(at('roundRect')).toBeLessThan(at('fillText'))
    const closed = recorder()
    drawLabels(closed, [node('Area', 'cluster', 0, { collapsed: true })], 1, look(), input)
    expect(closed.ops.some((o) => o.name === 'roundRect')).toBe(false)
  })

  it('sets size and weight by kind, in world units', () => {
    const ctx = recorder()
    drawLabels(
      ctx,
      [node('Site', 'root', 0), node('Mod', 'module', 300), node('Area', 'cluster', 600)],
      1,
      look(),
      input,
    )
    // the domain's name is placed first, then the centre's, then the area's
    const fonts = ctx.ops.filter((o) => o.name === 'fillText').map((o) => o.font)
    expect(fonts).toEqual(['700 15px sans-serif', '700 17px sans-serif', '600 12.5px sans-serif'])
  })

  it('shows only what the zoom rules allow', () => {
    const nodes = [
      node('Dom', 'module', 0),
      node('Area', 'cluster', 200),
      node('Part', 'part', 400),
    ]
    const far = recorder()
    drawLabels(far, nodes, 0.2, look(), input)
    expect(texts(far)).toEqual(['Dom'])
    const mid = recorder()
    drawLabels(mid, nodes, 0.5, look(), input)
    expect(texts(mid)).toEqual(['Dom', 'Area'])
    const near = recorder()
    drawLabels(near, nodes, 1, look(), input)
    expect(texts(near)).toEqual(['Dom', 'Area', 'Part'])
  })

  it('cuts a long name, except the selected one', () => {
    const long = 'z'.repeat(45)
    const cut = recorder()
    drawLabels(cut, [node('p1', 'part', 0, { label: long })], 1, look(), input)
    expect(texts(cut)).toEqual([`${'z'.repeat(36)}…`])
    const kept = recorder()
    drawLabels(kept, [node('p1', 'part', 0, { label: long })], 1, look({ selected: 'p1' }), input)
    expect(texts(kept)).toEqual([long])
  })

  it('moves a name that would overlap one placed to a free place, the more important placed first', () => {
    const nodes = [
      node('Part', 'part', 0, { label: 'Part' }),
      node('Area', 'cluster', 5, { label: 'Area' }),
      node('Far', 'part', 500, { label: 'Far' }),
    ]
    const ctx = recorder()
    drawLabels(ctx, nodes, 1, look(), input)
    // Area is set first, flat under its node; Part finds room above or beside rather than on it
    expect(texts(ctx)).toEqual(['Area', 'Part', 'Far'])
    const placed = placeLabels(nodes, 1, look(), input, (_n, size, t) => t.length * size * 0.6)
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++)
        expect(obbOverlaps(placed[i].box, placed[j].box), `${i} ${j}`).toBe(false)
  })

  it('leaves out a name with no free place, even the centre’s, a domain’s or the selected one’s', () => {
    // seven names in a tight row: some are set, the rest find a place or none, never on another
    const nodes = ['Root', 'Dom', 'Sel', 'Hov', 'A', 'B', 'C'].map((id, i) =>
      node(id, i === 0 ? 'root' : i === 1 ? 'module' : 'part', i * 24, { label: id.repeat(6) }),
    )
    const placed = placeLabels(
      nodes,
      1,
      look({ selected: 'Sel', hovered: 'Hov' }),
      input,
      (_n, size, t) => t.length * size * 0.6,
    )
    expect(placed.length).toBeGreaterThan(0)
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++)
        expect(obbOverlaps(placed[i].box, placed[j].box), `${i} ${j}`).toBe(false)
  })

  it('never turns a name: every name is level (the owner’s rule, 2026-12-06 on #1753)', () => {
    // a ring of nodes round a parent, close enough that names must move off their flat place
    const parent = node('P', 'module', 0, { y: 0 })
    const ring = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2
      return node(`n${i}`, 'part', Math.cos(a) * 30, {
        y: Math.sin(a) * 30,
        radius: 4,
        label: `Name ${i}`,
      })
    })
    const ctx = recorder()
    drawLabels(ctx, [parent, ...ring], 2, look(), {
      ...input,
      parentOf: () => ({ x: 0, y: 0 }),
    })
    const turns = ctx.ops.filter((o) => o.name === 'rotate').map((o) => o.args[0] as number)
    for (const turn of turns) expect(turn).toBe(0)
    const placed = placeLabels(
      [parent, ...ring],
      2,
      look(),
      {
        ...input,
        parentOf: () => ({ x: 0, y: 0 }),
      },
      (_n, size, t) => t.length * size * 0.6,
    )
    expect(placed.length).toBeGreaterThan(0)
    for (const label of placed) expect(label.box.angle, label.text).toBe(0)
  })

  it('keeps a name off a count badge', () => {
    // the badge of the closed area sits at its upper right; a name set above and right would cover it
    const nodes = [
      node('Closed', 'cluster', 0, { collapsed: true, size: 12, radius: 10 }),
      node('Near', 'part', 14, { y: -14, radius: 3, label: 'Near the badge' }),
    ]
    const placed = placeLabels(
      nodes,
      1,
      look(),
      { ...input },
      (_n, size, t) => t.length * size * 0.6,
    )
    const badge = { ...badgeCentre(0, 0, 10), r: badgeRadius(1) }
    for (const label of placed) expect(badgeHits(label.box, badge), label.text).toBe(false)
  })

  it('draws at dim * min(1, ap), and not at all while the node has barely appeared', () => {
    const ctx = recorder()
    drawLabels(ctx, [node('A', 'module', 0), node('B', 'module', 500)], 1, look(), {
      ...input,
      dim: (id) => (id === 'A' ? 0.14 : 1),
      ap: (id) => (id === 'B' ? 0.2 : 1),
    })
    expect(texts(ctx)).toEqual(['A'])
    expect(ctx.ops.find((o) => o.name === 'fillText')?.globalAlpha).toBe(0.14)
  })

  it('tints an area’s name by its colour, and a part’s is the text colour', () => {
    const ctx = recorder()
    drawLabels(ctx, [node('Area', 'cluster', 0), node('Part', 'part', 500)], 1, look(), input)
    const fills = ctx.ops.filter((o) => o.name === 'fillText').map((o) => o.fillStyle)
    expect(fills[0]).toBe('#87a3bf')
    expect(fills[1]).toBe('#eeeeee')
  })
})

describe('degreeOf', () => {
  it('counts the lines touching each node, by id or by node', () => {
    const a = node('a', 'part', 0)
    const degree = degreeOf([
      { key: '1', source: a, target: 'b', layer: 'x', count: 1 },
      { key: '2', source: 'b', target: 'c', layer: 'x', count: 1 },
    ])
    expect([degree('a'), degree('b'), degree('c'), degree('zz')]).toEqual([1, 2, 1, 0])
  })
})
