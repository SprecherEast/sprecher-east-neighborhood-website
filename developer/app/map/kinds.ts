import type { Palette } from './palette'
import type { StyleToken } from './style'

/** A theme token a kind of part is coloured with: a chart colour, or the quiet text grey for notes. */
export type KindToken = StyleToken | 'muted-foreground'

export type Kind = { key: string; label: string; token: KindToken }

/**
 * The kinds a reader tells apart by colour, few enough that each keeps a hue of its own. Every node type the
 * scanner writes belongs to one; a type the map has never heard of is "Other".
 */
export const KINDS: readonly Kind[] = [
  { key: 'area', label: 'Areas and groups', token: 'chart-2' },
  { key: 'ui', label: 'Screens and components', token: 'chart-1' },
  { key: 'data', label: 'Tables and blocks', token: 'chart-5' },
  { key: 'api', label: 'Endpoints and jobs', token: 'chart-6' },
  { key: 'library', label: 'Libraries', token: 'chart-3' },
  { key: 'agent', label: 'Agents and skills', token: 'chart-4' },
  { key: 'rule', label: 'Rules and checks', token: 'chart-warm-6' },
  { key: 'doc', label: 'Notes and decisions', token: 'muted-foreground' },
  { key: 'other', label: 'Other', token: 'primary' },
]

const TYPE_KIND: Record<string, string> = {
  site: 'area',
  module: 'area',
  'platform-area': 'area',
  feature: 'area',
  group: 'area',
  'page-cluster': 'area',
  screen: 'ui',
  'shared-component': 'ui',
  collection: 'data',
  global: 'data',
  block: 'data',
  endpoint: 'api',
  'mcp-tool': 'api',
  job: 'api',
  'scheduled-task': 'api',
  library: 'library',
  subagent: 'agent',
  role: 'agent',
  skill: 'agent',
  rule: 'rule',
  guideline: 'rule',
  'business-rule': 'rule',
  'process-doc': 'rule',
  check: 'rule',
  'ci-workflow': 'rule',
  note: 'doc',
  decision: 'doc',
}

const BY_KEY = new Map(KINDS.map((kind) => [kind.key, kind]))

/** The kind a node type belongs to. */
export function kindOf(type: string): Kind {
  return BY_KEY.get(TYPE_KIND[type] ?? 'other') as Kind
}

/** A kind by its key; an unknown key is "Other". */
export function kindByKey(key: string): Kind {
  return BY_KEY.get(key) ?? (BY_KEY.get('other') as Kind)
}

/** The colour a kind is drawn in, in the theme in force. */
export function kindColour(kind: Kind, palette: Palette): string {
  return kind.token === 'muted-foreground' ? palette.muted : palette.tokens[kind.token]
}

/** What a node type is called in a word, the same in the search results and the details' chip. */
const TAGS: Record<string, string> = {
  collection: 'table',
  global: 'table',
  endpoint: 'endpoint',
  screen: 'screen',
  'shared-component': 'component',
  'business-rule': 'rule',
  'process-doc': 'process',
  'ci-workflow': 'workflow',
  'mcp-tool': 'AI tool',
  'scheduled-task': 'task',
  'platform-area': 'area',
  'page-cluster': 'pages',
  subagent: 'agent',
  // the site and the architecture groups are drawn as the map's root and its first ring
  site: 'site',
  'architecture-group': 'group',
  // a folder of documents (the scanner's `group` type), and a module, by decision 0026's vocabulary
  group: 'folder',
  module: 'business area',
}
export const typeTag = (type: string) => TAGS[type] ?? type.replace(/-/g, ' ')

/**
 * A part's name, with its kind when it is named like what holds it (its area, its domain: `holders`), so it is never
 * mistaken for that node itself.
 */
export function partLabel(part: { name: string; type: string }, ...holders: string[]): string {
  return holders.includes(part.name) ? `${part.name} (${typeTag(part.type)})` : part.name
}

/** The node types listed in a panel instead of drawn: a note's sections, a category's libraries. */
const LISTED = new Set(['business-rule', 'library'])

/** Whether a node type is listed in a panel (its document's or its category's) rather than drawn. */
export const isListedType = (type: string) => LISTED.has(type)
