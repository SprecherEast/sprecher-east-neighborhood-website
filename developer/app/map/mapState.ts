import type { MapModel } from './model'
import type { Reveal } from './reveal'

/**
 * The layers on when the map opens: how the parts are built and fit together. The ones about how the team works
 * (rules, skills, agents) wait behind their switches: they mention nearly everything.
 */
export const DEFAULT_LAYERS = [
  'structure',
  'docs',
  'code',
  'ui',
  'data',
  'api',
  'mcp',
  'jobs',
  'libraries',
  'ci',
] as const

export function defaultLayers(model: MapModel): Set<string> {
  const known = new Set(model.graph.layers.map((layer) => layer.key))
  return new Set(DEFAULT_LAYERS.filter((key) => known.has(key)))
}

/**
 * How far the map is opened, as one key that changes whenever what is drawn changes by the reader's hand: the root,
 * the open domains and areas, the areas switched off, and the table and endpoint switches. The camera frames the
 * new drawing once it has spread whenever the key changes (`useCamera`).
 */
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

/**
 * What folds the controls panel again while the details need the room (`FloatingPanel`'s `reduceKey`): each new
 * pick, and each table or endpoint switch, so what a switch reveals is framed in the room the panel gives back.
 */
export function controlsFoldKey(selectedId: string | null, reveal: Reveal): string {
  return `${selectedId ?? ''}|${reveal.tables}|${reveal.endpoints}`
}
