import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { KINDS } from './kinds'
import { NODE_TOKENS } from './style'

const css = fs.readFileSync(
  path.resolve(__dirname, '../../../src/themes/default/theme.css'),
  'utf8',
)

/** The token values of one block of the theme file (the light block, or the dark one). */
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

describe.each([
  ['light', /:root,\s*\n?\[data-theme='light'\]/],
  ['dark', /\[data-theme='dark'\]/],
])('the map’s colours in the %s theme', (_name, selector) => {
  const theme = tokens(selector)

  it('has every colour the map draws with', () => {
    for (const token of [
      ...NODE_TOKENS,
      'background',
      'foreground',
      'muted-foreground',
      'border',
      'card',
      'primary',
      'warning',
    ])
      expect(theme[token], token).toBeTruthy()
  })

  it('shows every node and line colour against the page at 3:1 or better (WCAG 1.4.11)', () => {
    const drawn = [...NODE_TOKENS, ...KINDS.map((kind) => kind.token)]
    const weak = drawn.filter((token) => contrast(theme[token], theme.background) < 3)
    expect(weak).toEqual([])
  })

  it('draws names in the text colour at 4.5:1 or better', () => {
    expect(contrast(theme.foreground, theme.background)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('the map surface (always dark, in every theme)', () => {
  const light = tokens(/:root,\s*\n?\[data-theme='light'\]/)
  const dark = tokens(/\[data-theme='dark'\]/)
  const map = { ...light, ...dark }

  it('has its own deep blue surface, glow, glass panel and accent, set once for both modes', () => {
    for (const token of ['map-surface', 'map-glow', 'map-panel', 'map-accent', 'map-accent-strong'])
      expect(light[token], token).toBeTruthy()
    // a saturated blue: the blue channel well above red and green
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(light['map-glow'].slice(i, i + 2), 16))
    expect(b).toBeGreaterThan(r * 2)
    expect(b).toBeGreaterThan(g * 1.4)
  })

  it('keeps text readable on the panels and the accent, and every node colour visible on the surface', () => {
    expect(contrast(map.foreground, map['map-panel'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(map.foreground, map['map-surface'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(map.foreground, map['map-accent'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(map['map-accent-strong'], map['map-panel'])).toBeGreaterThanOrEqual(4.5)
    const weak = NODE_TOKENS.filter((token) => contrast(dark[token], map['map-surface']) < 3)
    expect(weak).toEqual([])
  })
})
