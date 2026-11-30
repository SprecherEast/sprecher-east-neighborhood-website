import type { MapModel } from './model'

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
