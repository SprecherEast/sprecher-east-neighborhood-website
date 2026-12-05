import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { hexToOklab, oklabDistance, oklabToHex, spreadColours } from './oklab'

const css = fs.readFileSync(
  path.resolve(__dirname, '../../../src/themes/default/theme.css'),
  'utf8',
)
function tokens(selectorStart: RegExp): Record<string, string> {
  const start = css.search(selectorStart)
  const block = css.slice(start, css.indexOf('}', start))
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]),
  )
}
function luminance(hex: string) {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2)
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('OKLab', () => {
  it('goes there and back without changing the colour', () => {
    for (const hex of ['#14805a', '#2b6cc4', '#ffffff', '#000000', '#d0679d'])
      expect(oklabToHex(hexToOklab(hex))).toBe(hex)
  })

  it('measures black and white about one apart, and a colour zero from itself', () => {
    expect(oklabDistance('#000000', '#ffffff')).toBeCloseTo(1, 2)
    expect(oklabDistance('#2b6cc4', '#2b6cc4')).toBe(0)
  })
})

describe.each([
  ['light', /:root,\s*\n?\[data-theme='light'\]/],
  ['dark', /\[data-theme='dark'\]/],
])('the domain colours in the %s theme', (_name, selector) => {
  const theme = tokens(selector)
  const bases = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6'].map(
    (t) => theme[t],
  )
  const colours = spreadColours(bases, 8, theme.background)

  it('gives up to eight domains colours that all look different from each other', () => {
    let least = Infinity
    for (let i = 0; i < colours.length; i++)
      for (let j = i + 1; j < colours.length; j++)
        least = Math.min(least, oklabDistance(colours[i], colours[j]))
    expect(least).toBeGreaterThanOrEqual(0.06)
  })

  it('keeps every area colour at 3:1 or better against the page (WCAG 1.4.11)', () => {
    expect(colours.filter((c) => contrast(c, theme.background) < 3)).toEqual([])
  })

  it('starts from the theme’s own first colour, so a theme change carries over', () => {
    expect(oklabDistance(colours[0], bases[0])).toBeLessThan(0.01)
  })
})

/** The architecture groups the map's first ring shows (decision 0026, 1.2): one colour each. */
const EIGHT_GROUPS = 8

describe('the domain colours across the two modes', () => {
  const light = tokens(/:root,\s*\n?\[data-theme='light'\]/)
  const dark = { ...light, ...tokens(/\[data-theme='dark'\]/) }
  const spread = (theme: Record<string, string>) =>
    spreadColours(
      ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6'].map((t) => theme[t]),
      EIGHT_GROUPS,
      theme['map-surface'],
    )
  const hue = (hex: string) => {
    const [, a, b] = hexToOklab(hex)
    return Math.atan2(b, a)
  }

  it('keeps each domain’s hue when the mode changes, so a domain keeps its colour', () => {
    const [l, d] = [spread(light), spread(dark)]
    l.forEach((colour, i) => {
      const apart = Math.abs(
        Math.atan2(Math.sin(hue(colour) - hue(d[i])), Math.cos(hue(colour) - hue(d[i]))),
      )
      expect(apart, `domain ${i}`).toBeLessThan((12 * Math.PI) / 180)
    })
  })

  it('keeps every domain colour at 3:1 or better on the map surface in both modes', () => {
    for (const theme of [light, dark])
      expect(spread(theme).filter((c) => contrast(c, theme['map-surface']) < 3)).toEqual([])
  })
})
