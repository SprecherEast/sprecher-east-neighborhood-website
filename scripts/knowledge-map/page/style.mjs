/**
 * How the system map page draws the scanner's vocabulary (#1463): one look for each node type and
 * one for each relationship type, so the legend can name every one. The look is defined here, once;
 * the page reads it from its data and never repeats a colour or a shape. A type the scanner adds
 * later gets a fallback look (`fallbackLook`) until it is given its own here; a test fails on any
 * type of the note schema that has none.
 *
 * Colours are for the dark theme; the page darkens them itself in the light theme.
 */

/** A node type's look: `hub` draws a ring with a core (a part that holds others), the rest a solid shape. */
export const NODE_LOOKS = {
  site: { shape: 'hub', color: '#eaf0ff' },
  module: { shape: 'hub', color: '#8ab4ff' },
  'platform-area': { shape: 'hub', color: '#4dd8e6' },
  feature: { shape: 'hub', color: '#7fd1c3' },
  'page-cluster': { shape: 'hub', color: '#a5d6a7' },
  group: { shape: 'hub', color: '#b0bec5' },
  screen: { shape: 'circle', color: '#69e0a5' },
  'shared-component': { shape: 'square', color: '#ce93d8' },
  block: { shape: 'square', color: '#f48fb1' },
  collection: { shape: 'square', color: '#ffb74d' },
  global: { shape: 'square', color: '#fff176' },
  endpoint: { shape: 'hexagon', color: '#f49ac1' },
  'mcp-tool': { shape: 'octagon', color: '#ff8a80' },
  job: { shape: 'triangle', color: '#ffab91' },
  'scheduled-task': { shape: 'triangle', color: '#bcaaa4' },
  library: { shape: 'diamond', color: '#90caf9' },
  'business-rule': { shape: 'pentagon', color: '#aed581' },
  note: { shape: 'circle', color: '#e6ee9c' },
  decision: { shape: 'diamond', color: '#ba68c8' },
  guideline: { shape: 'square', color: '#80cbc4' },
  'process-doc': { shape: 'square', color: '#9fa8da' },
  rule: { shape: 'pentagon', color: '#ffe082' },
  skill: { shape: 'circle', color: '#ff8a80' },
  role: { shape: 'hexagon', color: '#ffcc80' },
  subagent: { shape: 'diamond', color: '#ff79a8' },
  'ci-workflow': { shape: 'triangle', color: '#a1887f' },
  check: { shape: 'octagon', color: '#81d4fa' },
  'workflow-step': { shape: 'circle', color: '#ffcc80' },
}

/** A relationship type's look and the two phrases the panel reads it with (outgoing, incoming). */
export const EDGE_LOOKS = {
  uses: { color: '#8ab4ff', dash: [], out: 'uses', in: 'used by' },
  'depends-on': { color: '#5c9dff', dash: [9, 4], out: 'depends on', in: 'a dependency of' },
  renders: { color: '#4dd8e6', dash: [], out: 'renders', in: 'rendered by' },
  references: { color: '#ffcc80', dash: [5, 4], out: 'points at', in: 'pointed at by' },
  joins: { color: '#ffa726', dash: [8, 3, 2, 3], out: 'joins', in: 'joined by' },
  hooks: { color: '#ff8a80', dash: [2, 3], out: 'runs a hook on', in: 'hooked by' },
  edits: { color: '#f48fb1', dash: [6, 3], out: 'is edited in', in: 'edits' },
  exposes: { color: '#f49ac1', dash: [], out: 'exposes', in: 'exposed by' },
  reads: { color: '#7fd1c3', dash: [5, 4], out: 'reads', in: 'read by' },
  writes: { color: '#ffb74d', dash: [], out: 'writes', in: 'written by' },
  mentions: { color: '#c4c9dc', dash: [1.5, 5], out: 'mentions', in: 'mentioned by' },
  'decided-by': { color: '#ce93d8', dash: [7, 5], out: 'was decided by', in: 'decided' },
  documents: { color: '#aed581', dash: [3, 3], out: 'documents', in: 'documented by' },
  calls: { color: '#ffd54f', dash: [4, 4], out: 'calls', in: 'called by' },
  'owned-by': { color: '#ffe082', dash: [12, 3], out: 'is owned by', in: 'owns' },
  triggers: { color: '#ff7043', dash: [3, 6], out: 'triggers', in: 'triggered by' },
  runs: { color: '#9ccc65', dash: [], out: 'runs', in: 'run by' },
  'next-step': {
    color: '#26c6da',
    dash: [9, 3, 2, 3, 2, 3],
    out: 'comes before',
    in: 'comes after',
  },
  mirrors: { color: '#bcaaa4', dash: [10, 4], out: 'mirrors', in: 'mirrored by' },
  contains: { color: '#9fb0c8', dash: [], out: 'contains', in: 'is part of' },
}

const FALLBACK_COLORS = [
  '#b39dff',
  '#4fc3f7',
  '#69e0a5',
  '#ffb74d',
  '#f06292',
  '#dce775',
  '#4db6ac',
]
const FALLBACK_SHAPES = [
  'circle',
  'square',
  'hexagon',
  'diamond',
  'pentagon',
  'triangle',
  'octagon',
]

/** A look for a type nobody has styled yet: stable (the same key always gets the same one). */
export function fallbackLook(key) {
  let h = 0
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return {
    shape: FALLBACK_SHAPES[h % FALLBACK_SHAPES.length],
    color: FALLBACK_COLORS[(h >>> 3) % FALLBACK_COLORS.length],
  }
}

/** "shared-component" → "Shared component". */
const ACRONYMS = new Set(['ci', 'mcp', 'api', 'ui'])
export const humanize = (key) => {
  const [first, ...rest] = key.split('-').map((w) => (ACRONYMS.has(w) ? w.toUpperCase() : w))
  return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(' ')
}

export const nodeLook = (type) => NODE_LOOKS[type] ?? fallbackLook(type)

export const edgeLook = (type) => ({
  dash: [],
  out: type,
  in: `${type} (incoming)`,
  ...(EDGE_LOOKS[type] ?? { color: fallbackLook(type).color }),
})
