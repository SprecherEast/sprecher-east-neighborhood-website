import { describe, expect, it } from 'vitest'

import { fitSpokes, radialLabel, spokeNamed, spokeBoxes, uprightMeet } from './labelGeometry'
import { drawLabels, groupSpots } from './labels2d'
import type { Look } from './paint2d'
import type { ViewNode } from './view'

describe('groupSpots', () => {
  const group = { key: 'g', cluster: 'k', text: 'Rules', size: 8, x: 100, y: 50, reach: 30 }

  it('offers only places clear of the group, above, below and beside it, never across its dots', () => {
    const spots = groupSpots(group, 60, 12, 4)
    expect(spots.length).toBeGreaterThanOrEqual(4)
    for (const s of spots) {
      // the nearest point of the name's box to the group's middle lies outside the group's reach
      const nx = Math.max(s.x, Math.min(group.x, s.x + s.w))
      const ny = Math.max(s.y, Math.min(group.y, s.y + s.h))
      expect(Math.hypot(nx - group.x, ny - group.y)).toBeGreaterThanOrEqual(group.reach)
    }
    const sides = spots.map((s) => Math.sign(Math.round(s.x + s.w / 2 - group.x)))
    expect(sides).toContain(1)
    expect(sides).toContain(-1)
  })
})

describe('radialLabel', () => {
  it('sets a name on the right half outward along its spoke, reading left to right from just outside its node', () => {
    const at = radialLabel({ x: 100, y: 0, radius: 6 }, 3)
    expect(at.angle).toBeCloseTo(0)
    expect(at.align).toBe('left')
    expect(at.x).toBeCloseTo(109)
    expect(at.y).toBeCloseTo(0)
  })

  it('turns a name on the left half the other way up, so it never reads upside down', () => {
    const at = radialLabel({ x: -100, y: 0, radius: 6 }, 3)
    expect(Math.abs(at.angle)).toBeLessThan(Math.PI / 2 + 1e-9)
    expect(at.align).toBe('right')
    expect(at.x).toBeCloseTo(-109)
  })

  it('keeps a name above or below the middle on its spoke', () => {
    const at = radialLabel({ x: 0, y: -100, radius: 6 }, 3)
    expect(Math.hypot(at.x, at.y)).toBeCloseTo(109)
    expect(Math.abs(at.angle)).toBeLessThanOrEqual(Math.PI / 2 + 1e-9)
  })
})

describe('drawLabels', () => {
  it('names no node that lies outside the room on screen, where its name could only be cut by the edge', () => {
    const texts: string[] = []
    const ctx = {
      canvas: { width: 400, height: 300, clientWidth: 400 },
      getTransform: () => ({ a: 1, d: 1, e: 0, f: 0 }),
      measureText: (t: string) => ({ width: t.length * 6 }),
      fillText: (t: string) => texts.push(t),
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
    } as unknown as CanvasRenderingContext2D
    const node = (id: string, label: string, x: number) =>
      ({
        id,
        label,
        level: 'module',
        part: -1,
        cluster: '',
        module: id,
        group: id,
        kind: 'area',
        tone: 0,
        size: 1,
        collapsed: false,
        radius: 6,
        x,
        y: 150,
      }) as ViewNode
    const look = {
      palette: { font: 'P', muted: '#999999', foreground: '#ffffff', background: '#000000' },
      areas: ['#336699'],
      focus: null,
      selected: null,
      room: () => ({ x: 0, y: 0, w: 400, h: 300 }),
    } as unknown as Look
    drawLabels(ctx, [node('m:in', 'Inside', 200), node('m:out', 'Outside', -40)], 1, look)
    expect(texts).toContain('Inside')
    expect(texts).not.toContain('Outside')
  })

  it('lets a name along a spoke give way when it would run past the edge or onto a neighbour’s', () => {
    const texts: string[] = []
    const ctx = {
      canvas: { width: 400, height: 400, clientWidth: 400 },
      getTransform: () => ({ a: 1, d: 1, e: 200, f: 200 }),
      measureText: (t: string) => ({ width: t.length * 6 }),
      fillText: (t: string) => texts.push(t),
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      save() {},
      restore() {},
      translate() {},
      rotate() {},
    } as unknown as CanvasRenderingContext2D
    const area = (id: string, label: string, x: number, y: number, size: number) =>
      ({
        id,
        label,
        level: 'cluster',
        part: -1,
        cluster: id,
        module: 'm',
        group: id,
        kind: 'area',
        tone: 0,
        size,
        collapsed: false,
        radius: 5,
        x,
        y,
      }) as ViewNode
    const look = {
      palette: { font: 'P', muted: '#999999', foreground: '#ffffff', background: '#000000' },
      areas: ['#336699'],
      focus: null,
      selected: null,
      radial: true,
      room: () => ({ x: 0, y: 0, w: 400, h: 400 }),
    } as unknown as Look
    drawLabels(
      ctx,
      [
        area('c:a', 'Roomy', 0, -60, 9),
        // a long name that would run past the top edge
        area('c:b', 'A name much too long to fit before the edge', 60, -150, 8),
        // a smaller area on almost the same spoke as the first
        area('c:c', 'Crowded', 1, -62, 2),
      ],
      1,
      look,
    )
    expect(texts).toContain('Roomy')
    expect(texts).not.toContain('A name much too long to fit before the edge')
    expect(texts).not.toContain('Crowded')
  })
})

describe('spokeNamed', () => {
  const n = (id: string, level: ViewNode['level'], collapsed = true) =>
    ({ id, level, collapsed }) as ViewNode
  const oneDomain = [
    n('root', 'root', false),
    n('m:a', 'module', false),
    n('m:b', 'module'),
    n('c:x', 'cluster'),
  ]
  const expanded = [
    n('root', 'root', false),
    n('m:a', 'module', false),
    n('m:b', 'module', false),
    n('c:x', 'cluster'),
  ]

  it('runs the areas’ names along their spokes once two domains or more are open (Expand all), where they never meet', () => {
    expect(spokeNamed(n('c:x', 'cluster'), expanded, false)).toBe(true)
    expect(spokeNamed(n('m:a', 'module'), expanded, false)).toBe(false)
  })

  it('keeps the names beside their nodes, upright, with one domain open', () => {
    expect(spokeNamed(n('c:x', 'cluster'), oneDomain, false)).toBe(false)
  })

  it('runs the areas’ names along their spokes on a narrow screen, where a fan of upright names would cross its lines', () => {
    expect(spokeNamed(n('c:x', 'cluster'), oneDomain, false, true)).toBe(true)
    expect(spokeNamed(n('m:a', 'module'), oneDomain, false, true)).toBe(false)
    expect(spokeNamed(n('p1', 'part'), oneDomain, false, true)).toBe(false)
  })

  it('runs the areas’ and the parts’ names along their spokes in the mind map', () => {
    expect(spokeNamed(n('c:x', 'cluster'), oneDomain, true)).toBe(true)
    expect(spokeNamed(n('p1', 'part'), oneDomain, true)).toBe(true)
    expect(spokeNamed(n('p1', 'part'), expanded, false)).toBe(false)
  })
})

describe('fitSpokes with other names about', () => {
  const spoke = (id: string, x: number, y: number) => ({
    node: { id, x, y, radius: 4, collapsed: false } as ViewNode,
    text: id,
    font: '10px P',
    priority: 5_000,
    w: 60,
    h: 12,
  })
  const bounds = { x: -500, y: -500, w: 1000, h: 1000 }

  it('leaves out a spoke name that would cross a name already placed', () => {
    // a name placed just outside the node on the spoke to the right
    const placed = [{ x: 120, y: -8, w: 30, h: 16 }]
    expect(fitSpokes([spoke('a', 100, 0)], bounds, 1, placed)).toHaveLength(0)
    expect(fitSpokes([spoke('a', 100, 0)], bounds, 1, [])).toHaveLength(1)
  })

  it('gives the boxes a kept spoke name covers, so later names keep off it', () => {
    const kept = fitSpokes([spoke('a', 100, 0)], bounds, 1, [])
    const boxes = spokeBoxes(kept)
    const covers = (x: number, y: number) =>
      boxes.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
    expect(covers(135, 0)).toBe(true)
    expect(covers(135, 40)).toBe(false)
  })
})

describe('uprightMeet', () => {
  const name = (x: number, y: number) => ({ x, y, r: 6, w: 70, h: 20 })
  it('tells when upright names under close nodes would overlap', () => {
    expect(uprightMeet([name(0, 0), name(50, 10)])).toBe(true)
  })
  it('keeps names level while each has room under its node', () => {
    expect(uprightMeet([name(0, 0), name(90, 0), name(0, 60)])).toBe(false)
  })
})
