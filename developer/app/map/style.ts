import type { LineType } from './lineSpec'

export type { LineType }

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

/** A layer's colour, and the kind of line it draws (`lineSpec.ts`: its dashes, strength and arrowheads). */
export type LayerStyle = { token: StyleToken; type: LineType }
export type Styles = { layers: Record<string, LayerStyle> }

const TYPES: LineType[] = ['other', 'uses', 'mention', 'applies', 'reference', 'shares']

/**
 * The layers the scanner writes today, each in a hue of its own among those switched on when the map opens
 * (structure, notes, code, components, data, API, AI agent tools, jobs, libraries, CI), so a lit line says
 * what kind of link it is by colour alone. The ones about how the team works reuse hues with another stripe.
 */
const KNOWN_LAYERS: Record<string, LayerStyle> = {
  structure: { token: 'chart-1', type: 'other' },
  docs: { token: 'chart-warm-6', type: 'mention' },
  code: { token: 'chart-2', type: 'uses' },
  ui: { token: 'chart-6', type: 'uses' },
  data: { token: 'chart-5', type: 'data' },
  api: { token: 'chart-3', type: 'flow' },
  mcp: { token: 'info', type: 'uses' },
  jobs: { token: 'chart-warm-1', type: 'flow' },
  libraries: { token: 'chart-4', type: 'uses' },
  ci: { token: 'done', type: 'reference' },
  skills: { token: 'chart-4', type: 'reference' },
  agents: { token: 'chart-6', type: 'shares' },
  rules: { token: 'chart-2', type: 'applies' },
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
      .map((l) => `${KNOWN_LAYERS[l].token}/${KNOWN_LAYERS[l].type}`),
  )
  ;[...layers].sort().forEach((layer, i) => {
    if (KNOWN_LAYERS[layer]) {
      out[layer] = KNOWN_LAYERS[layer]
      return
    }
    const type = TYPES[i % TYPES.length]
    let slot = i
    while (usedLooks.has(`${NODE_TOKENS[slot % NODE_TOKENS.length]}/${type}`)) slot++
    const token = NODE_TOKENS[slot % NODE_TOKENS.length]
    usedLooks.add(`${token}/${type}`)
    out[layer] = { token, type }
  })
  return { layers: out }
}
