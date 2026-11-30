import { describe, expect, it } from 'vitest'

import { mixColours, resolvePalette, withAlpha } from './palette'
import { NODE_TOKENS } from './style'

describe('mixColours', () => {
  it('blends two hex colours by a share of the second', () => {
    expect(mixColours('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mixColours('#ff0000', '#0000ff', 0)).toBe('#ff0000')
    expect(mixColours('#ff0000', '#0000ff', 1)).toBe('#0000ff')
  })
  it('reads three-digit hex too', () => {
    expect(mixColours('#f00', '#00f', 0)).toBe('#ff0000')
  })
})

describe('withAlpha', () => {
  it('turns a hex colour into the same colour with an opacity, for the canvas', () => {
    expect(withAlpha('#336699', 0.5)).toBe('rgba(51, 102, 153, 0.5)')
  })
})

describe('resolvePalette', () => {
  const values: Record<string, string> = {
    '--background': '#101418',
    '--foreground': '#eeeeee',
    '--muted-foreground': '#999999',
    '--border': '#333333',
    '--card': '#1a1f24',
    '--primary': '#42755e',
    '--warning': '#d9a400',
    '--font-sans': 'Poppins',
  }
  for (const token of NODE_TOKENS) values[`--${token}`] = '#336699'
  const palette = resolvePalette(
    (name) => values[name] ?? '',
    (css) => css,
  )

  it('reads every token the map draws with from the theme', () => {
    expect(palette.background).toBe('#101418')
    expect(palette.warning).toBe('#d9a400')
    expect(Object.keys(palette.tokens)).toEqual([...NODE_TOKENS])
    expect(palette.tokens['chart-1']).toBe('#336699')
  })

  it('says whether the theme is dark from its background', () => {
    expect(palette.dark).toBe(true)
    const light = resolvePalette(
      (n) => (n === '--background' ? '#f9f8f5' : (values[n] ?? '')),
      (c) => c,
    )
    expect(light.dark).toBe(false)
  })

  it('lights spheres with a theme colour: the text colour in a dark theme, the card in a light one', () => {
    expect(palette.highlight).toBe('#eeeeee')
    const light = resolvePalette(
      (n) => (n === '--background' ? '#f9f8f5' : (values[n] ?? '')),
      (c) => c,
    )
    expect(light.highlight).toBe('#1a1f24')
  })

  it('fails loudly when the theme lacks a token, instead of drawing in black', () => {
    expect(() =>
      resolvePalette(
        () => '',
        (c) => c,
      ),
    ).toThrow(/The theme has no --/)
  })
})
