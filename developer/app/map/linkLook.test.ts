import { describe, expect, it } from 'vitest'

import {
  dashOffset,
  linkArrow,
  linkFlows,
  linkColour,
  linkParticles,
  linkWidth,
  particleColour,
  type LinkLookInput,
} from './linkLook'
import type { Palette } from './palette'
import { buildStyles, NODE_TOKENS } from './style'
import type { ViewLink } from './view'

const palette = {
  dark: true,
  tokens: Object.fromEntries(NODE_TOKENS.map((t) => [t, '#336699'])),
} as unknown as Palette
const styles = buildStyles(['structure', 'code'])
const link: ViewLink = { key: 'a|b|code', source: 'a', target: 'b', layer: 'code', count: 1 }
const other: ViewLink = { key: 'c|d|code', source: 'c', target: 'd', layer: 'code', count: 1 }
const focus = { nodes: new Set(['a', 'b']), links: new Set([link.key]) }
const input = (over: Partial<LinkLookInput> = {}): LinkLookInput => ({
  palette,
  styles,
  focus,
  particles: true,
  ...over,
})

describe('the look of a line', () => {
  it('is strong when lit, dim behind a focus, and quieter at rest', () => {
    expect(linkColour(link, input())).toBe('#336699')
    expect(linkColour(other, input())).toContain('0.1)')
    expect(linkColour(other, input({ focus: null }))).toContain('0.38')
  })

  it('draws a line of the drill-down in the colour of what it opens, bright, thickest from the root', () => {
    const domain = {
      ...other,
      tree: true,
      source: { level: 'root' },
      target: { tone: 1 },
    } as unknown as typeof other
    const area = { ...domain, source: { level: 'module' } } as unknown as typeof other
    expect(linkColour(domain, input({ focus: null, areas: ['#000000', '#ff0000'] }))).toBe(
      'rgba(255, 0, 0, 0.85)',
    )
    expect(linkWidth(domain, null)).toBeGreaterThan(linkWidth(area, null))
  })

  it('grows with how many relationships it stands for, and when lit', () => {
    expect(linkWidth({ ...other, count: 8 }, null)).toBeGreaterThan(linkWidth(other, null))
    expect(linkWidth(link, focus)).toBeGreaterThan(linkWidth(link, null))
  })

  it('carries travelling light only on lit lines, and only while it may move', () => {
    expect(linkParticles(link, input())).toBeGreaterThan(0)
    expect(linkParticles(other, input())).toBe(0)
    expect(linkParticles(link, input({ particles: false }))).toBe(0)
  })

  it('shows an arrowhead instead when the light is still (reduced motion), on lit lines only', () => {
    expect(linkArrow(link, input())).toBe(0)
    expect(linkArrow(link, input({ particles: false }))).toBeGreaterThan(0)
    expect(linkArrow(other, input({ particles: false }))).toBe(0)
  })

  it('keeps a line from an area to one of its parts quiet, even lit, so an open area is not a fan of bright lines', () => {
    const toPart = {
      ...link,
      key: 'c:k|p1|tree',
      tree: true,
      source: { level: 'cluster' },
      target: { tone: 0, level: 'part' },
    } as unknown as ViewLink
    const lit = input({ focus: { nodes: new Set(), links: new Set([toPart.key]) } })
    expect(linkColour(toPart, lit)).toMatch(/rgba\(.*, 0\.(\d+)\)/)
    expect(Number(/, (0\.\d+)\)$/.exec(linkColour(toPart, lit))?.[1])).toBeLessThanOrEqual(0.4)
    expect(linkWidth(toPart, lit.focus)).toBeLessThanOrEqual(0.8)
    expect(linkParticles(toPart, lit)).toBe(0)
    expect(linkArrow(toPart, input({ ...lit, particles: false }))).toBe(0)
  })

  it('lifts the travelling light toward the page’s light in dark mode, and deepens it in light mode, so it reads on the line', () => {
    const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16)
    const tokens = Object.fromEntries(NODE_TOKENS.map((t) => [t, '#336699']))
    const dark = {
      dark: true,
      highlight: '#eeeeee',
      foreground: '#eeeeee',
      tokens,
    } as unknown as Palette
    const light = {
      dark: false,
      highlight: '#ffffff',
      foreground: '#1a1a1a',
      tokens,
    } as unknown as Palette
    expect(lum(particleColour(link, input({ palette: dark })))).toBeGreaterThan(lum('#336699'))
    expect(lum(particleColour(link, input({ palette: light })))).toBeLessThan(lum('#336699'))
  })
})

describe('flowing dashes', () => {
  // the docs layer is dotted, data is dashed, code is solid (style.ts)
  const styles3 = buildStyles(['docs', 'data', 'code'])
  const dotted: ViewLink = { key: 'a|b|docs', source: 'a', target: 'b', layer: 'docs', count: 1 }
  const back: ViewLink = { key: 'b|a|docs', source: 'b', target: 'a', layer: 'docs', count: 1 }
  const solid: ViewLink = { key: 'a|b|code', source: 'a', target: 'b', layer: 'code', count: 1 }
  const lit = { nodes: new Set(['a', 'b']), links: new Set([dotted.key, back.key, solid.key]) }
  const look = (over: Partial<LinkLookInput> = {}) =>
    input({ styles: styles3, focus: lit, ...over })

  it('flows a lit dashed or dotted line, and only while motion is allowed and the reader is active', () => {
    expect(linkFlows(dotted, look())).toBe(true)
    expect(linkFlows(solid, look())).toBe(false)
    expect(linkFlows(dotted, look({ particles: false }))).toBe(false)
    expect(linkFlows(dotted, look({ focus: null }))).toBe(false)
  })

  it('carries no travelling light on a flowing line, and an arrowhead once it is still', () => {
    expect(linkParticles(dotted, look())).toBe(0)
    expect(linkParticles(solid, look())).toBeGreaterThan(0)
    expect(linkArrow(dotted, look())).toBe(0)
    expect(linkArrow(dotted, look({ particles: false }))).toBeGreaterThan(0)
  })

  it('moves the dashes steadily from the source toward the target, calmly', () => {
    // a canvas dash offset that falls moves the pattern forward along the path
    const t0 = dashOffset(1000, 1)
    const t1 = dashOffset(1100, 1)
    expect(t1).toBeLessThan(t0)
    // calm: under 40 CSS pixels a second, whatever the zoom
    expect(Math.abs(t1 - t0) * 10).toBeLessThan(40)
    expect(Math.abs(dashOffset(1100, 2) - dashOffset(1000, 2))).toBeCloseTo(Math.abs(t1 - t0) / 2)
  })

  it('keeps light travelling on every lit line in 3D, where lines are drawn without stripes', () => {
    expect(linkFlows(dotted, look({ stripes: false }))).toBe(false)
    expect(linkParticles(dotted, look({ stripes: false }))).toBeGreaterThan(0)
  })

  it('flows both ways on a two-way relationship: each direction is its own line toward its own target', () => {
    expect(linkFlows(dotted, look())).toBe(true)
    expect(linkFlows(back, look())).toBe(true)
  })
})

describe('the drill-down lines', () => {
  it('carry an arrowhead from the hub toward what it opens, at rest, whether lit or not', () => {
    const opens = {
      key: 'm:site|c:x|tree',
      source: { level: 'module' },
      target: { tone: 0, level: 'cluster' },
      layer: 'structure',
      count: 1,
      tree: true,
    } as unknown as ViewLink
    expect(linkArrow(opens, input({ focus: null }))).toBeGreaterThan(0)
    expect(linkArrow(opens, input({ focus: null, particles: false }))).toBeGreaterThan(0)
    // not on the quiet lines from an area to each of its parts
    const toPart = {
      ...opens,
      source: { level: 'cluster' },
      target: { tone: 0, level: 'part' },
    } as unknown as ViewLink
    expect(linkArrow(toPart, input({ focus: null }))).toBe(0)
  })
})
