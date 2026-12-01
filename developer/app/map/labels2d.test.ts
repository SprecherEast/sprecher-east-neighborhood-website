import { describe, expect, it } from 'vitest'

import { radialLabel } from './labelGeometry'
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
})
