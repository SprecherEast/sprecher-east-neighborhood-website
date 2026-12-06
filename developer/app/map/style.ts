import { layerType } from './layerTypes'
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
  // MOCKUP (#1708): the To remove layer (an error, by the token's meaning) and the To build layer
  'destructive',
  'muted-foreground',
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
  structure: { token: 'chart-1', type: layerType('structure') },
  docs: { token: 'chart-warm-6', type: layerType('docs') },
  code: { token: 'chart-2', type: layerType('code') },
  ui: { token: 'chart-6', type: layerType('ui') },
  data: { token: 'chart-5', type: layerType('data') },
  api: { token: 'chart-3', type: layerType('api') },
  mcp: { token: 'info', type: layerType('mcp') },
  jobs: { token: 'chart-warm-1', type: layerType('jobs') },
  libraries: { token: 'chart-4', type: layerType('libraries') },
  ci: { token: 'done', type: layerType('ci') },
  skills: { token: 'chart-4', type: layerType('skills') },
  agents: { token: 'chart-6', type: layerType('agents') },
  rules: { token: 'chart-2', type: layerType('rules') },
  // MOCKUP (#1708): a broken rule is a solid line with a cross, in the error colour; a planned one dashed with an
  // open head in the quiet text grey (the planned look of C4 and UML diagrams), which no layer's hue can be mistaken for
  'to-remove': { token: 'destructive', type: 'violation' },
  'to-build': { token: 'muted-foreground', type: 'todo' },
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
