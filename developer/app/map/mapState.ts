import type { MapModel } from './model'
import type { Reveal } from './reveal'

/**
 * The layers on when the map opens: how the parts are built and fit together. The ones that mention nearly everything
 * (notes and decisions, rules, skills, agents) and the data model and API lines wait behind their switches, as the
 * agreed spec has it.
 */
export const DEFAULT_LAYERS = ['structure', 'code', 'ui', 'mcp', 'jobs', 'libraries', 'ci'] as const

export function defaultLayers(model: MapModel): Set<string> {
  const known = new Set(model.graph.layers.map((layer) => layer.key))
  return new Set(DEFAULT_LAYERS.filter((key) => known.has(key)))
}

/**
 * How far the map is opened, as one key that changes whenever what is drawn changes by the reader's hand: the root,
 * the open domains and areas, the areas switched off, and the table and endpoint switches. The camera frames the
 * new drawing once it has spread whenever the key changes (`useCamera`).
 */
/**
 * How many relationships each layer has, for the count beside its switch: a line to build counts on To build only; a
 * line that violates a rule on its own layer and on To remove.
 */
export function countLayerLines(model: MapModel): Map<string, number> {
  const counts = new Map<string, number>()
  const add = (layer: string) => counts.set(layer, (counts.get(layer) ?? 0) + 1)
  for (const edge of model.edges) {
    add(edge.status === 'to-build' ? 'to-build' : edge.layer)
    if (edge.status === 'to-remove') add('to-remove')
  }
  return counts
}

export function drillKey(d: {
  rootOpen: boolean
  modulesOpen: ReadonlySet<string>
  open: ReadonlySet<string>
  hidden: ReadonlySet<string>
  reveal: Reveal
}): string {
  return [
    d.rootOpen,
    [...d.modulesOpen].join(','),
    [...d.open].join(','),
    [...d.hidden].join(','),
    d.reveal.tables,
    d.reveal.endpoints,
  ].join('|')
}

/** What folds the controls at once while they need to give the map room: each pick, each Expand all or Collapse. */
export function controlsFoldKey(selectedId: string | null, drillAll: number): string {
  return `${selectedId ?? ''}|${drillAll}`
}

/** The table and endpoint switches, which fold the controls once the reader leaves them (`usePanelFold`). */
export function switchesKey(reveal: Reveal): string {
  return `${reveal.tables}|${reveal.endpoints}`
}
