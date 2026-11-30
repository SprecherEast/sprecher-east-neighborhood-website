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

/** OKLab to `#rrggbb`, clipped to what a screen shows. */
export function oklabToHex([L, A, B]: Oklab): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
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
const fromLch = ({ l, c, h }: Lch) => oklabToHex([l, c * Math.cos(h), c * Math.sin(h)])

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
 * `count` colours that look as different from each other as possible, for the areas: candidates all around the
 * hue circle at the theme's own colourfulness (the mean of `bases`) and at three lightnesses stepping away from
 * the page (`background`), keeping only those at 3:1 or better against it; then, starting from the first base,
 * each next colour is the candidate farthest from every one already chosen. The first colours are the most
 * distinct, so the largest areas get them. Same input, same output.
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
  const candidates: string[] = []
  for (const step of [0, 0.09, 0.18])
    for (let i = 0; i < 72; i++)
      candidates.push(fromLch({ l: l + away * step, c, h: (i / 72) * Math.PI * 2 }))
  const usable = candidates.filter((hex) => contrastRatio(hex, background) >= 3)
  const chosen = [oklabToHex(hexToOklab(bases[0]))]
  const nearest = usable.map((hex) => oklabDistance(hex, chosen[0]))
  while (chosen.length < Math.min(count, usable.length)) {
    let far = 0
    nearest.forEach((d, i) => {
      if (d > nearest[far]) far = i
    })
    chosen.push(usable[far])
    usable.forEach((hex, i) => (nearest[i] = Math.min(nearest[i], oklabDistance(hex, usable[far]))))
  }
  return Array.from({ length: count }, (_, i) => chosen[i % chosen.length])
}
