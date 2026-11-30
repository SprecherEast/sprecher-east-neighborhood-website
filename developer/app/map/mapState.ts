import type { Clusters } from './clusters'
import { kindOf } from './kinds'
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

/** Every cluster switched off but one: what "only this one" does. */
export function soloClusters(clusters: Clusters, only: string): Set<string> {
  return new Set(clusters.list.map((c) => c.key).filter((key) => key !== only))
}

/** The clusters that hold content types: what the data-model view opens. */
export function dataClusters(model: MapModel, clusters: Clusters): Set<string> {
  return new Set(
    clusters.list
      .filter((c) => c.members.some((i) => kindOf(model.nodes[i].type).key === 'data'))
      .map((c) => c.key),
  )
}

/**
 * What must change so that a part is drawn on its own: its cluster opened and switched on. Returns the same sets
 * when nothing needs changing, so the caller can tell by reference.
 */
export function reveal(
  clusters: Clusters,
  part: number,
  open: ReadonlySet<string>,
  hidden: ReadonlySet<string>,
): { open: ReadonlySet<string>; hidden: ReadonlySet<string> } {
  const key = clusters.clusterOf[part]
  const nextOpen = open.has(key) ? open : new Set([...open, key])
  const nextHidden = hidden.has(key) ? new Set([...hidden].filter((k) => k !== key)) : hidden
  return { open: nextOpen, hidden: nextHidden }
}
