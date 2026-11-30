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
])('the area colours in the %s theme', (_name, selector) => {
  const theme = tokens(selector)
  const bases = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6'].map(
    (t) => theme[t],
  )
  const colours = spreadColours(bases, 26, theme.background)

  it('gives 26 areas colours that all look different from each other', () => {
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
