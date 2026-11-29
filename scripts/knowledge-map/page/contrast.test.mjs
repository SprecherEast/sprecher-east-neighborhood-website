import fs from 'node:fs'

import { describe, expect, it } from 'vitest'

import { NODE_LOOKS } from './style.mjs'

/**
 * WCAG 2.1 AA for the page's own colours (#1463), in both themes. jsdom has no layout, so the
 * automated accessibility check cannot judge contrast; this reads the colours the style sheet
 * defines and checks the pairs the page actually draws.
 */
const CSS = fs.readFileSync('scripts/knowledge-map/page/template.html', 'utf8')
const block = (selector) => {
  const start = CSS.indexOf(selector + '{')
  const body = CSS.slice(start + selector.length + 1, CSS.indexOf('}', start))
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
  )
}
const THEMES = {
  dark: block(':root'),
  light: { ...block(':root'), ...block(':root[data-theme=light]') },
}

const parse = (value) => {
  if (value.startsWith('#')) {
    const hex = value.length === 4 ? value.replace(/\w/g, '$&$&').replace('#', '') : value.slice(1)
    const v = parseInt(hex.slice(0, 6), 16)
    return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255, a: 1 }
  }
  const [r, g, b, a = 1] = value.match(/[\d.]+/g).map(Number)
  return { r, g, b, a }
}
const over = (top, under) => ({
  r: top.r * top.a + under.r * (1 - top.a),
  g: top.g * top.a + under.g * (1 - top.a),
  b: top.b * top.a + under.b * (1 - top.a),
  a: 1,
})
const luminance = ({ r, g, b }) => {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each(Object.entries(THEMES))("the %s theme's colours (#1463)", (name, vars) => {
  const color = (key) => parse(vars[key])
  // the page behind everything: the gradient's three stops
  const pages = ['bg', 'bg2', 'bg3'].map(color)
  // a glass panel over each of them, then the tinted surfaces the panel holds
  const panels = pages.map((page) => over(color('panel'), page))
  const tinted = (tint) => panels.map((panel) => over(color(tint), panel))

  it.each(['text', 'ink2', 'muted', 'faint', 'accent', 'strong', 'warn'])(
    '%s text reads on the panel (4.5:1)',
    (key) => {
      for (const surface of panels) expect(ratio(color(key), surface)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each([
    ['ink2', 'f2'],
    ['muted', 'f1'],
    ['muted', 'panel2'],
    ['text', 'shade'],
    ['muted', 'shade'],
    ['accent', 'hover'],
    ['ink2', 'f1'],
  ])('%s text reads on the %s surface (4.5:1)', (text, tint) => {
    for (const surface of tinted(tint))
      expect(ratio(color(text), surface)).toBeGreaterThanOrEqual(4.5)
  })

  it('draws the canvas\'s labels and the amber "changed" mark so they read on the page', () => {
    for (const page of pages) {
      expect(ratio(color('cv-ink'), page)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(color('cv-ring'), page)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(color('cv-path'), page)).toBeGreaterThanOrEqual(3)
      expect(ratio(color('changed'), page)).toBeGreaterThanOrEqual(3)
    }
  })

  it('draws every node type in a colour that stands out from the page (3:1), as the page tones it for this theme', () => {
    for (const [type, look] of Object.entries(NODE_LOOKS)) {
      // the site itself is drawn as a white sphere with a ring in the page's ink, not in its colour
      if (type === 'site') continue
      const base = parse(look.color)
      const keep = 1 - Number(/const LIGHT_DARKEN = ([\d.]+)/.exec(CSS)[1])
      const drawn =
        name === 'light' ? { r: base.r * keep, g: base.g * keep, b: base.b * keep, a: 1 } : base
      for (const page of pages) {
        expect(ratio(drawn, page), `${type} on ${name}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
})
