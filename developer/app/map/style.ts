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
 * The layers the scanner writes today, each in a hue of its own among those switched on when the map opens
 * (structure, notes, code, components, data, API, AI agent tools, jobs, libraries, CI), so a lit line says
 * what kind of link it is by colour alone. The ones about how the team works reuse hues with another stripe.
 */
const KNOWN_LAYERS: Record<string, LayerStyle> = {
  structure: { token: 'chart-1', dash: 'solid' },
  docs: { token: 'chart-warm-6', dash: 'dots' },
  code: { token: 'chart-2', dash: 'solid' },
  ui: { token: 'chart-6', dash: 'solid' },
  data: { token: 'chart-5', dash: 'long' },
  api: { token: 'chart-3', dash: 'long' },
  mcp: { token: 'info', dash: 'dots' },
  jobs: { token: 'chart-warm-1', dash: 'dots' },
  libraries: { token: 'chart-4', dash: 'long' },
  ci: { token: 'done', dash: 'dots' },
  skills: { token: 'chart-4', dash: 'dots' },
  agents: { token: 'chart-6', dash: 'long' },
  rules: { token: 'chart-2', dash: 'dots' },
}

/**
 * A colour and a line style for every relationship layer, so the switch, the legend and the line read as one
 * thing. A layer the map has never heard of takes the next free colour-and-stripe pair, by its place in
 * alphabetical order, so every pair stays unique. Same input, same output.
 */
export function buildStyles(layers: readonly string[]): Styles {
  const out: Record<string, LayerStyle> = {}
  const usedLooks = new Set(
    layers
      .filter((l) => KNOWN_LAYERS[l])
      .map((l) => `${KNOWN_LAYERS[l].token}/${KNOWN_LAYERS[l].dash}`),
  )
  ;[...layers].sort().forEach((layer, i) => {
    if (KNOWN_LAYERS[layer]) {
      out[layer] = KNOWN_LAYERS[layer]
      return
    }
    const dash = DASHES[i % DASHES.length]
    let slot = i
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
