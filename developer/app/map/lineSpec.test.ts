import { describe, expect, it } from 'vitest'

import {
  ARROW_AT,
  ARROW_BACK_AT,
  arrowSize,
  bendOf,
  controlPoint,
  dashFor,
  DASH_MARCH,
  dashOffsetAt,
  drawnAlpha,
  hotAlpha,
  hotWidth,
  isCalm,
  isHot,
  lineAlpha,
  lineWidthOf,
  marches,
  particlesOf,
  PARTICLE_RADIUS,
  PARTICLE_SPEED,
  screenWidth,
  TRACE,
  treeAlpha,
  treeWidth,
} from './lineSpec'

describe('the agreed line spec: curves', () => {
  it('bends tree lines 0.05, other lines 0.16 and a traced path 0.1 of their length', () => {
    expect(bendOf({ tree: true })).toBe(0.05)
    expect(bendOf({ tree: false })).toBe(0.16)
    expect(bendOf({ tree: false, traced: true })).toBe(0.1)
  })

  it('puts the control point on the perpendicular through the middle', () => {
    expect(controlPoint({ x: 0, y: 0 }, { x: 100, y: 0 }, 0.16)).toEqual({ x: 50, y: 16 })
    const reverse = controlPoint({ x: 100, y: 0 }, { x: 0, y: 0 }, 0.16)
    expect(reverse).toEqual({ x: 50, y: -16 })
  })
})

describe('the agreed line spec: tree lines', () => {
  it('has alpha 0.5 from the centre and 0.32 from anywhere else', () => {
    expect(treeAlpha('root')).toBe(0.5)
    expect(treeAlpha('module')).toBe(0.32)
    expect(treeAlpha('cluster')).toBe(0.32)
  })

  it('has width 3.2 from the centre, 2.1 from a domain and 1.3 below', () => {
    expect(treeWidth('root')).toBe(3.2)
    expect(treeWidth('module')).toBe(2.1)
    expect(treeWidth('cluster')).toBe(1.3)
    expect(treeWidth('part')).toBe(1.3)
  })
})

describe('the agreed line spec: other lines', () => {
  it('has width (data 0.9, else 1.1) + log2(count + 1) * 0.9', () => {
    expect(lineWidthOf('data', 1)).toBeCloseTo(0.9 + 0.9)
    expect(lineWidthOf('uses', 3)).toBeCloseTo(1.1 + 0.9 * 2)
    expect(lineWidthOf('other', 7)).toBeCloseTo(1.1 + 0.9 * 3)
  })

  it('has alpha by type: mention 0.28, data 0.3, uses 0.42, applies 0.26, the two layers 1, else 0.48', () => {
    expect(lineAlpha('mention')).toBe(0.28)
    expect(lineAlpha('data')).toBe(0.3)
    expect(lineAlpha('uses')).toBe(0.42)
    expect(lineAlpha('applies')).toBe(0.26)
    for (const t of ['flow', 'shares', 'other'] as const) expect(lineAlpha(t)).toBe(0.48)
    // a line to remove or to build is read at full strength: the refactoring is sized from it
    for (const t of ['violation', 'todo'] as const) expect(lineAlpha(t)).toBe(1)
  })

  it('takes 0.6 of its alpha for a reference line', () => {
    expect(lineAlpha('reference')).toBeCloseTo(0.48 * 0.6)
  })
})

describe('the agreed line spec: dashes', () => {
  it('has each type its pattern, divided by max(k, 0.5)', () => {
    expect(dashFor('todo', 1)).toEqual([6, 4])
    expect(dashFor('reference', 1)).toEqual([2, 5])
    expect(dashFor('shares', 1)).toEqual([7, 5])
    expect(dashFor('mention', 1)).toEqual([1.5, 5])
    expect(dashFor('uses', 1)).toEqual([4, 4])
    expect(dashFor('applies', 1)).toEqual([2, 5])
    expect(dashFor('other', 1)).toEqual([])
    expect(dashFor('data', 1)).toEqual([])
    expect(dashFor('flow', 1)).toEqual([])
    expect(dashFor('uses', 2)).toEqual([2, 2])
    expect(dashFor('uses', 0.1)).toEqual([8, 8])
  })

  it('marches only on hot lines by default, offset -now / 40 / max(k, 0.5)', () => {
    expect(DASH_MARCH).toBe('hot')
    expect(marches(true, 'uses')).toBe(true)
    expect(marches(false, 'uses')).toBe(false)
    expect(dashOffsetAt(4000, 1)).toBe(-100)
    expect(dashOffsetAt(4000, 0.25)).toBe(-200)
  })

  it('marches on every dashed line only when the switch is set to every', () => {
    expect(marches(false, 'uses', 'every')).toBe(true)
    expect(marches(false, 'other', 'every')).toBe(false)
  })
})

describe('the agreed line spec: hot and calm lines', () => {
  const focus = { nodes: new Set<string>(), links: new Set(['x']), traced: false }

  it('is hot when it touches the focus centre and no path is traced', () => {
    expect(isHot('x', focus)).toBe(true)
    expect(isHot('y', focus)).toBe(false)
    expect(isHot('x', { ...focus, traced: true })).toBe(false)
    expect(isHot('x', null)).toBe(false)
  })

  it('takes alpha x 2.1 capped at 1 and width x 1.5', () => {
    expect(hotAlpha(0.3)).toBeCloseTo(0.63)
    expect(hotAlpha(0.6)).toBe(1)
    expect(hotWidth(2)).toBe(3)
  })

  it('draws with alpha x min(dim) x min(ap); non-tree lines are calm (x 0.4) in a crowd or the mind map', () => {
    expect(drawnAlpha({ alpha: 0.5, dims: [1, 0.14], aps: [1, 1] })).toBeCloseTo(0.07)
    expect(drawnAlpha({ alpha: 0.5, dims: [1, 1], aps: [1, 0.5] })).toBeCloseTo(0.25)
    expect(drawnAlpha({ alpha: 0.5, dims: [1, 1], aps: [1, 0.01] })).toBe(0)
    expect(drawnAlpha({ alpha: 0.5, dims: [1, 1], aps: [1, 1], calm: true })).toBeCloseTo(0.2)
  })
})

describe('the opening calm rule', () => {
  const focus = { nodes: new Set<string>(), links: new Set<string>(), traced: false }

  it('calms every line but the centre’s own, whatever the part count, while nothing is in focus', () => {
    expect(isCalm({ tree: false, fromLevel: 'part', focus: null })).toBe(true)
    expect(isCalm({ tree: false, fromLevel: 'module', focus: null })).toBe(true)
    expect(isCalm({ tree: true, fromLevel: 'module', focus: null })).toBe(true)
    expect(isCalm({ tree: true, fromLevel: 'cluster', focus: null })).toBe(true)
    // the first level stands out: the lines from the centre to each domain
    expect(isCalm({ tree: true, fromLevel: 'root', focus: null })).toBe(false)
  })

  it('calms nothing once a part is in focus, hovered or selected', () => {
    for (const fromLevel of ['root', 'module', 'cluster', 'part'] as const)
      for (const tree of [true, false])
        expect(isCalm({ tree, fromLevel, focus }), `${fromLevel} ${tree}`).toBe(false)
  })
})

describe('the agreed line spec: sizes on screen', () => {
  it('has line width w / sqrt(max(k, 0.35))', () => {
    expect(screenWidth(2, 1)).toBe(2)
    expect(screenWidth(2, 0.1)).toBeCloseTo(2 / Math.sqrt(0.35))
  })

  it('has arrowheads at 0.58 with size (5 + w) / sqrt(max(k, 0.35))', () => {
    expect(ARROW_AT).toBe(0.58)
    expect(ARROW_BACK_AT).toBe(0.42)
    expect(arrowSize(3, 1)).toBe(8)
    expect(arrowSize(3, 0.1)).toBeCloseTo(8 / Math.sqrt(0.35))
  })

  it('has particles at 0.00045 a ms, radius 2.6 / sqrt(max(k, 0.35))', () => {
    expect(PARTICLE_SPEED).toBe(0.00045)
    expect(PARTICLE_RADIUS(1)).toBe(2.6)
    expect(PARTICLE_RADIUS(0.1)).toBeCloseTo(2.6 / Math.sqrt(0.35))
  })
})

describe('the agreed line spec: particles', () => {
  it('runs three a direction, phase i / 3, alpha sin(pi t) * 0.95', () => {
    const dots = particlesOf(0, 1)
    expect(dots.map((d) => d.t)).toEqual([0, 1 / 3, 2 / 3])
    expect(dots[0].alpha).toBe(0)
    expect(dots[1].alpha).toBeCloseTo(Math.sin(Math.PI / 3) * 0.95)
    expect(particlesOf(1000, 1)[0].t).toBeCloseTo(0.45)
  })

  it('runs the other way as t falling, for a line that is not navigation', () => {
    expect(particlesOf(1000, -1)[0].t).toBeCloseTo(1 - 0.45)
  })
})

describe('the agreed line spec: a traced path', () => {
  it('has a warm glow at alpha 0.22, width 12 / sqrt(k), and the line at 0.95, 2.6 / sqrt(k)', () => {
    expect(TRACE).toEqual({ glowAlpha: 0.22, glowWidth: 12, alpha: 0.95, width: 2.6 })
  })
})
