/**
 * Colours in OKLab, the perceptual colour space (Björn Ottosson, 2020: https://bottosson.github.io/posts/oklab/),
 * where equal distances look about equally different. Used to spread the areas' colours and to check they differ.
 */
export type Oklab = [number, number, number]

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

/** `#rrggbb` to OKLab. */
export function hexToOklab(hex: string): Oklab {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => toLinear(c / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** The linear red, green and blue of an OKLab colour; outside 0 to 1 where a screen cannot show it. */
function linearRgb([L, A, B]: Oklab): number[] {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** OKLab to `#rrggbb`, clipped to what a screen shows. */
export function oklabToHex(colour: Oklab): string {
  const rgb = linearRgb(colour)
  return `#${rgb
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, toGamma(c))) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** How different two colours look: the distance between them in OKLab. */
export function oklabDistance(a: string, b: string): number {
  const [p, q] = [hexToOklab(a), hexToOklab(b)]
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

type Lch = { l: number; c: number; h: number }
const toLch = (hex: string): Lch => {
  const [l, a, b] = hexToOklab(hex)
  return { l, c: Math.hypot(a, b), h: Math.atan2(b, a) }
}
const inGamut = (colour: Oklab) => linearRgb(colour).every((c) => c >= -1e-4 && c <= 1 + 1e-4)

/**
 * The colour of a lightness, chroma and hue as a hex colour. One a screen cannot show loses chroma until it can
 * (gamut mapping as CSS Color 4 does), keeping its lightness and its hue: clipping each channel instead would
 * turn the hue, and a domain would change colour between the light and the dark mode.
 */
const fromLch = ({ l, c, h }: Lch) => {
  const at = (chroma: number): Oklab => [l, chroma * Math.cos(h), chroma * Math.sin(h)]
  if (inGamut(at(c))) return oklabToHex(at(c))
  let [lo, hi] = [0, c]
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (inGamut(at(mid))) lo = mid
    else hi = mid
  }
  return oklabToHex(at(lo))
}

/** The WCAG contrast ratio between two colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
    const [r, g, bl] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => toLinear(c / 255))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * `count` colours that look as different from each other as possible, for the domains: hues spaced evenly round
 * the circle from the theme's first colour (`bases[0]`, kept as it is), at the theme's own colourfulness (the mean
 * of `bases`), every third one a step lighter or darker so many colours still differ, each moved away from the page
 * (`background`) only as far as it needs to reach 3:1. The hues depend only on the first colour's hue and the count,
 * so a domain keeps its colour when the mode changes, only lighter or darker. Same input, same output.
 */
export function spreadColours(
  bases: readonly string[],
  count: number,
  background: string,
): string[] {
  const lch = bases.map(toLch)
  const l = lch.reduce((sum, p) => sum + p.l, 0) / lch.length
  const c = lch.reduce((sum, p) => sum + p.c, 0) / lch.length
  const away = toLch(background).l < 0.5 ? 1 : -1
  const first = oklabToHex(hexToOklab(bases[0]))
  const h0 = lch[0].h
  return Array.from({ length: count }, (_, i) => {
    if (i === 0 && contrastRatio(first, background) >= 3) return first
    const h = h0 + (i / count) * Math.PI * 2
    const row = (i % 3) * 0.09
    // the least move away from the page that reaches 3:1
    for (let step = 0; step <= 0.5; step += 0.03) {
      const hex = fromLch({ l: l + away * (row + step), c, h })
      if (contrastRatio(hex, background) >= 3) return hex
    }
    return fromLch({ l: l + away * 0.5, c, h })
  })
}
