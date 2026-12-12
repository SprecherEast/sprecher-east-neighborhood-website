import { NODE_TOKENS, type StyleToken } from './style'

/** The theme colours the map draws with, as CSS colours the canvas understands, for the theme in force. */
export type Palette = {
  background: string
  foreground: string
  muted: string
  border: string
  card: string
  /** The light the spheres are lit with: the page's light surface or text colour, never a literal white */
  highlight: string
  /** The map's own glow colour (`--map-glow`), for the soft pulse; the accent where the theme sets none */
  glow: string
  primary: string
  warning: string
  dark: boolean
  font: string
  tokens: Record<StyleToken, string>
}

const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n)))

function parseHex(hex: string): [number, number, number] {
  const text = hex.trim().replace('#', '')
  const full = text.length === 3 ? [...text].map((c) => c + c).join('') : text.slice(0, 6)
  const n = parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** `#rrggbb` of `from` moved `share` (0 to 1) of the way to `to`; both are hex. */
export function mixColours(from: string, to: string, share: number): string {
  const a = parseHex(from)
  const b = parseHex(to)
  const channels = a.map((c, i) => clampByte(c + (b[i] - c) * share))
  return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

/**
 * The grey of a hex colour at the same relative luminance (WCAG 2), so a greyed node keeps the contrast its colour
 * has with the map's surface.
 */
export function greyOf(hex: string): string {
  const [r, g, b] = parseHex(hex).map((c) => toLinear(c / 255))
  const level = clampByte(toSrgb(0.2126 * r + 0.7152 * g + 0.0722 * b) * 255)
  return `#${level.toString(16).padStart(2, '0').repeat(3)}`
}

/** A hex colour with an opacity (0 to 1), as a CSS colour the canvas understands. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/** Relative luminance below a half: the theme is a dark one. */
function isDark(hex: string): boolean {
  const [r, g, b] = parseHex(hex)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5
}

/**
 * Reads the palette from the page's CSS custom properties (`read('--primary')`). `normalize` turns any CSS
 * colour the theme uses into hex (the browser does it, through a canvas), which the blends need.
 */
export function resolvePalette(
  read: (name: string) => string,
  normalize: (css: string) => string,
): Palette {
  const colour = (name: string) => {
    const raw = read(name).trim()
    if (!raw) throw new Error(`The theme has no ${name}`)
    return normalize(raw)
  }
  const tokens = Object.fromEntries(
    NODE_TOKENS.map((token) => [token, colour(`--${token}`)]),
  ) as Record<StyleToken, string>
  const background = colour('--background')
  const foreground = colour('--foreground')
  const card = colour('--card')
  const dark = isDark(background)
  const glow = read('--map-glow').trim()
  return {
    background,
    foreground,
    muted: colour('--muted-foreground'),
    border: colour('--border'),
    card,
    highlight: dark ? foreground : card,
    glow: glow ? normalize(glow) : colour('--primary'),
    primary: colour('--primary'),
    warning: colour('--warning'),
    dark,
    font: read('--font-sans').trim() || 'sans-serif',
    tokens,
  }
}

/**
 * The palette in the browser: custom properties as `element` sees them (the map draws in the theme's dark colours,
 * set on its own root), colours normalised by a canvas.
 */
export function readPagePalette(element: Element = document.documentElement): Palette {
  const style = getComputedStyle(element)
  const probe = document.createElement('canvas').getContext('2d')
  if (!probe) throw new Error('A canvas is needed to read the page colours')
  const normalize = (css: string) => {
    // a known colour first, so a value the canvas cannot parse is seen as unchanged
    probe.fillStyle = '#000000'
    probe.fillStyle = css
    const value = String(probe.fillStyle)
    if (value.startsWith('#')) return value
    // rgba(...) from a colour with alpha: keep the colour part
    const m = value.match(/\d+(\.\d+)?/g)
    return m
      ? `#${m
          .slice(0, 3)
          .map((c) => clampByte(Number(c)).toString(16).padStart(2, '0'))
          .join('')}`
      : value
  }
  return resolvePalette((name) => style.getPropertyValue(name), normalize)
}
