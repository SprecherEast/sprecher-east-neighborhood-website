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

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

describe.each([
  ['light', /:root,\s*\n?\[data-theme='light'\]/],
  ['dark', /\[data-theme='dark'\]/],
])('the map surface in the %s theme', (mode, selector) => {
  const light = tokens(/:root,\s*\n?\[data-theme='light'\]/)
  // dark inherits a token it leaves out
  const theme = mode === 'light' ? light : { ...light, ...tokens(selector) }
  const MAP = ['map-surface', 'map-glow', 'map-panel', 'map-accent', 'map-accent-strong']

  it('has a surface, glow, glass panel and accent of its own in this mode', () => {
    for (const token of MAP) expect(tokens(selector)[token], token).toBeTruthy()
  })

  it('is a green family matching the site’s green: the green channel leads in every map colour', () => {
    for (const token of MAP) {
      const [r, g, b] = rgb(theme[token])
      expect(g, token).toBeGreaterThan(r)
      expect(g, token).toBeGreaterThanOrEqual(b)
    }
  })

  it(
    mode === 'dark'
      ? 'glows a saturated green on a deep surface'
      : 'is a light surface with a luminous middle',
    () => {
      if (mode === 'dark') {
        const [r, g, b] = rgb(theme['map-glow'])
        expect(g).toBeGreaterThan(r * 2)
        expect(g).toBeGreaterThan(b * 1.3)
        expect(luminance(theme['map-surface'])).toBeLessThan(0.006)
        // the glow stays dim enough that nodes and lines stand out against it
        expect(luminance(theme['map-glow'])).toBeLessThan(0.05)
        const weak = [...NODE_TOKENS, ...KINDS.map((kind) => kind.token)].filter(
          (token) => contrast(theme[token], theme['map-glow']) < 3,
        )
        expect(weak).toEqual([])
      } else {
        expect(luminance(theme['map-surface'])).toBeGreaterThan(0.6)
        expect(luminance(theme['map-glow'])).toBeGreaterThan(luminance(theme['map-surface']))
      }
    },
  )

  it('keeps text readable on the panels, the surface and the accent, and every node colour visible', () => {
    expect(contrast(theme.foreground, theme['map-panel'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(theme.foreground, theme['map-surface'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(theme.foreground, theme['map-glow'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(theme['primary-foreground'], theme['map-accent'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(theme['map-accent-strong'], theme['map-panel'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(theme['muted-foreground'], theme['map-panel'])).toBeGreaterThanOrEqual(4.5)
    const drawn = [...NODE_TOKENS, ...KINDS.map((kind) => kind.token)]
    const weak = drawn.filter((token) => contrast(theme[token], theme['map-surface']) < 3)
    expect(weak).toEqual([])
  })

  it('shows every toggle track, which is the colour of what it stands for, against the panel at 3:1 or better (WCAG 1.4.11)', () => {
    const tracks = [...NODE_TOKENS, ...KINDS.map((kind) => kind.token)]
    const weak = tracks.filter((token) => contrast(theme[token], theme['map-panel']) < 3)
    expect(weak).toEqual([])
  })

  it('shows the switch thumb against every toggle track at 3:1 or better, through its outline', () => {
    // the outline is the scrim colour at 45%, over the track (`Switch`, on a coloured track)
    const outline = (track: string) =>
      '#' +
      rgb(track)
        .map((c) =>
          Math.round(c * 0.55)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    const tracks = [...NODE_TOKENS, ...KINDS.map((kind) => kind.token)]
    const weak = tracks.filter((token) => contrast(theme['on-image'], outline(theme[token])) < 3)
    expect(weak).toEqual([])
  })
})
