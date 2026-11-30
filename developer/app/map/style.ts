export type Shape =
  'sphere' | 'square' | 'hexagon' | 'octagon' | 'diamond' | 'triangle' | 'tile' | 'ring' | 'disc'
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

export type NodeStyle = {
  shape: Shape
  token: StyleToken
  radius: number
  /** What the eye should find first (the site and its modules): it glows and is named on a pill at rest */
  primary: boolean
}
export type LayerStyle = { token: StyleToken; dash: Dash }
export type Styles = { nodes: Record<string, NodeStyle>; layers: Record<string, LayerStyle> }

/** What the owner's description fixes: the shape of a kind of node, and its size where it is not an ordinary one. */
const KNOWN: Record<string, { shape: Shape; radius?: number; primary?: boolean }> = {
  site: { shape: 'disc', radius: 30, primary: true },
  module: { shape: 'disc', radius: 22, primary: true },
  'platform-area': { shape: 'disc', radius: 20 },
  feature: { shape: 'disc', radius: 18 },
  group: { shape: 'ring', radius: 16 },
  'page-cluster': { shape: 'ring', radius: 13 },
  collection: { shape: 'square', radius: 10 },
  global: { shape: 'square', radius: 10 },
  block: { shape: 'square', radius: 9 },
  endpoint: { shape: 'hexagon', radius: 10 },
  'mcp-tool': { shape: 'hexagon', radius: 10 },
  job: { shape: 'hexagon', radius: 10 },
  'scheduled-task': { shape: 'hexagon', radius: 10 },
  library: { shape: 'octagon', radius: 10 },
  subagent: { shape: 'diamond', radius: 11 },
  role: { shape: 'diamond', radius: 11 },
  check: { shape: 'triangle', radius: 10 },
  'ci-workflow': { shape: 'triangle', radius: 11 },
  rule: { shape: 'tile', radius: 9 },
  guideline: { shape: 'tile', radius: 9 },
  'business-rule': { shape: 'tile', radius: 8 },
  'process-doc': { shape: 'tile', radius: 9 },
  screen: { shape: 'sphere', radius: 9 },
  'shared-component': { shape: 'sphere', radius: 9 },
  note: { shape: 'sphere', radius: 8 },
  decision: { shape: 'sphere', radius: 8 },
  skill: { shape: 'sphere', radius: 9 },
}

const FALLBACK_SHAPES: Shape[] = [
  'sphere',
  'square',
  'hexagon',
  'octagon',
  'diamond',
  'triangle',
  'tile',
]
const DASHES: Dash[] = ['solid', 'long', 'dots']

/**
 * A look for every node type and relationship layer. A node type's colour is its slot in the palette in
 * alphabetical order; two types that would share a shape and a colour are moved on to the next colour, so
 * the pair is always unique. Layers take colours and line styles the same way. Same input, same output.
 */
export function buildStyles(nodeTypes: readonly string[], layers: readonly string[]): Styles {
  const nodes: Record<string, NodeStyle> = {}
  const taken = new Set<string>()
  const sortedTypes = [...nodeTypes].sort()
  sortedTypes.forEach((type, i) => {
    const known = KNOWN[type]
    const shape = known?.shape ?? FALLBACK_SHAPES[i % FALLBACK_SHAPES.length]
    let slot = i
    while (taken.has(`${shape}/${NODE_TOKENS[slot % NODE_TOKENS.length]}`)) slot++
    const token = NODE_TOKENS[slot % NODE_TOKENS.length]
    taken.add(`${shape}/${token}`)
    nodes[type] = { shape, token, radius: known?.radius ?? 9, primary: known?.primary ?? false }
  })
  const layerStyles: Record<string, LayerStyle> = {}
  const usedLooks = new Set<string>()
  const sortedLayers = [...layers].sort()
  sortedLayers.forEach((layer, i) => {
    // structure is always the plain, quiet line
    let slot = layer === 'structure' ? 0 : i + 1
    const dash = layer === 'structure' ? 'solid' : DASHES[i % DASHES.length]
    while (usedLooks.has(`${NODE_TOKENS[slot % NODE_TOKENS.length]}/${dash}`)) slot++
    const token = NODE_TOKENS[slot % NODE_TOKENS.length]
    usedLooks.add(`${token}/${dash}`)
    layerStyles[layer] = { token, dash }
  })
  return { nodes, layers: layerStyles }
}

/** A colour for each module's territory on the map, by its place in alphabetical order. Same input, same output. */
export function moduleTokens(keys: readonly string[]): Map<string, StyleToken> {
  return new Map(
    [...keys].sort().map((key, i) => [key, NODE_TOKENS[i % NODE_TOKENS.length]] as const),
  )
}
