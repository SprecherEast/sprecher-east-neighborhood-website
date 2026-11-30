export type Dash = 'solid' | 'long' | 'dots'

/**
 * The theme tokens the map draws with (src/platform/theme/tokens.ts), read at run time so light, dark and
 * any seasonal theme carry over. Amber (`warning`) is left out on purpose: it only ever means a gap.
 */
export const NODE_TOKENS = [
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'chart-6',
  'chart-warm-1',
  'chart-warm-3',
  'chart-warm-6',
  'primary',
  'info',
  'done',
  'success',
] as const
export type StyleToken = (typeof NODE_TOKENS)[number]

export type LayerStyle = { token: StyleToken; dash: Dash }
export type Styles = { layers: Record<string, LayerStyle> }

const DASHES: Dash[] = ['solid', 'long', 'dots']

/**
 * A colour and a line style for every relationship layer, so the switch, the legend and the line read as one
 * thing: by its place in alphabetical order, moved on to the next colour when a pair is taken, so every pair is
 * unique. Structure is always the plain line. Same input, same output.
 */
export function buildStyles(layers: readonly string[]): Styles {
  const out: Record<string, LayerStyle> = {}
  const usedLooks = new Set<string>()
  ;[...layers].sort().forEach((layer, i) => {
    let slot = layer === 'structure' ? 0 : i + 1
    const dash = layer === 'structure' ? 'solid' : DASHES[i % DASHES.length]
    while (usedLooks.has(`${NODE_TOKENS[slot % NODE_TOKENS.length]}/${dash}`)) slot++
    const token = NODE_TOKENS[slot % NODE_TOKENS.length]
    usedLooks.add(`${token}/${dash}`)
    out[layer] = { token, dash }
  })
  return { layers: out }
}

/** The canvas line dash for a stripe, in screen pixels; null for a solid line. */
export function dashPattern(dash: Dash): number[] | null {
  if (dash === 'long') return [6, 4]
  if (dash === 'dots') return [1.5, 3]
  return null
}
