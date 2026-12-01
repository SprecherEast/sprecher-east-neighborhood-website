import { describe, expect, it } from 'vitest'

import { drawNode, FADED_DOT_PX, ringColour, sphereStops, type Look } from './paint2d'
import type { Palette } from './palette'
import type { ViewNode } from './view'

/** A canvas that only records the circles drawn. */
function recorder() {
  const arcs: number[] = []
  const gradient = { addColorStop: () => undefined }
  const ctx = {
    arcs,
    beginPath: () => undefined,
    arc: (_x: number, _y: number, r: number) => arcs.push(r),
    fill: () => undefined,
    stroke: () => undefined,
    setLineDash: () => undefined,
    createRadialGradient: () => gradient,
    roundRect: () => undefined,
    fillText: () => undefined,
  }
  return ctx as unknown as CanvasRenderingContext2D & { arcs: number[] }
}

const palette = {
  dark: false,
  background: '#ffffff',
  foreground: '#111111',
  highlight: '#ffffff',
  muted: '#666666',
  card: '#ffffff',
  font: 'sans-serif',
  tokens: {},
} as unknown as Palette
const area: ViewNode = {
  id: 'c:big',
  part: -1,
  level: 'cluster',
  module: 'site',
  collapsed: true,
  cluster: 'big',
  group: 'big',
  label: 'Big',
  kind: 'area',
  tone: 0,
  size: 150,
  radius: 36,
  x: 0,
  y: 0,
}

describe('drawNode', () => {
  it('draws a faded area as a small dot, never a large pale disc behind the focus', () => {
    const look: Look = {
      palette,
      areas: ['#336699'],
      focus: { nodes: new Set(['other']), links: new Set() },
      selected: 'other',
    }
    for (const k of [0.5, 1, 3]) {
      const ctx = recorder()
      drawNode(ctx, area, k, look)
      expect(ctx.arcs).toHaveLength(1)
      expect(ctx.arcs[0] * k).toBeLessThanOrEqual(FADED_DOT_PX)
    }
  })

  it('draws a lit area at its full size', () => {
    const ctx = recorder()
    drawNode(ctx, area, 1, { palette, areas: ['#336699'], focus: null, selected: null })
    expect(Math.max(...ctx.arcs)).toBeGreaterThanOrEqual(area.radius)
  })
})

describe('sphereStops', () => {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16)
    return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
  }
  const dark = {
    ...palette,
    dark: true,
    background: '#0a1440',
    highlight: '#f2f5ff',
    primary: '#3d6bff',
  } as Palette
  const root: ViewNode = { ...area, id: 'root', level: 'root', radius: 18 }

  it('shades the root as a lit sphere: a bright highlight falling to a deep rim in the accent', () => {
    const stops = sphereStops(root, { palette: dark, areas: ['#336699'] })
    const first = stops[0][1]
    const last = stops[stops.length - 1][1]
    expect(lum(first) - lum(last)).toBeGreaterThan(0.35)
    // the rim takes the accent's hue: more blue than red
    const n = parseInt(last.slice(1), 16)
    expect(n & 255).toBeGreaterThan((n >> 16) & 255)
  })

  it('shades every other node from a whitened centre to its own colour', () => {
    const stops = sphereStops(area, { palette: dark, areas: ['#336699'] })
    expect(stops[stops.length - 1][1]).toBe('#336699')
    expect(lum(stops[0][1])).toBeGreaterThan(lum('#336699'))
  })
})

describe('the root in each mode', () => {
  const channel = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1, 7), 16)
    return (
      0.2126 * channel((n >> 16) & 255) +
      0.7152 * channel((n >> 8) & 255) +
      0.0722 * channel(n & 255)
    )
  }
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  // the map's own colours inside its root: light mint and deep green
  const light = {
    ...palette,
    dark: false,
    background: '#e6f1ea',
    highlight: '#f3f9f5',
    primary: '#2c5a45',
    foreground: '#1a1a1a',
  } as Palette
  const dark = {
    ...palette,
    dark: true,
    background: '#03130d',
    highlight: '#e8e6e3',
    primary: '#8fd8b2',
    foreground: '#e8e6e3',
  } as Palette
  const root: ViewNode = { ...area, id: 'root', level: 'root', radius: 18 }

  it('draws its “more inside” ring at 3:1 or better on the surface in both modes (WCAG 1.4.11)', () => {
    for (const p of [light, dark]) {
      const ring = ringColour(root, { palette: p, areas: ['#14805a'] })
      expect(contrast(ring, p.background), String(p.dark)).toBeGreaterThanOrEqual(3)
    }
    const domain: ViewNode = { ...area, level: 'module' }
    expect(
      contrast(ringColour(domain, { palette: light, areas: ['#14805a'] }), light.background),
    ).toBeGreaterThanOrEqual(3)
  })

  it('shades it as a lit sphere in dark mode too, from its light to a deep rim', () => {
    const stops = sphereStops(root, { palette: dark, areas: ['#336699'] })
    expect(lum(stops[0][1]) - lum(stops[stops.length - 1][1])).toBeGreaterThan(0.6)
  })
})
