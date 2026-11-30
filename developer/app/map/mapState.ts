import type { MapModel } from './model'

/** The layers on when the map opens: the tree, and the relationships a reader most often follows. */
export const DEFAULT_LAYERS = ['structure', 'docs', 'code', 'data', 'api'] as const

export function defaultLayers(model: MapModel): Set<string> {
  const known = new Set(model.graph.layers.map((layer) => layer.key))
  return new Set(DEFAULT_LAYERS.filter((key) => known.has(key)))
}

/** Every module switched off but one: what "only this one" does. The roots, which no switch hides, stay. */
export function soloModules(model: MapModel, only: string): Set<string> {
  return new Set(model.modules.map((m) => m.key).filter((key) => key !== only))
}

/** The nodes that have something inside them below the first level: what "collapse all" folds, leaving the overview. */
export function collapseAllNodes(model: MapModel): Set<number> {
  const out = new Set<number>()
  model.nodes.forEach((_, i) => {
    if (model.children[i].length > 0 && model.depth[i] >= 1) out.add(i)
  })
  return out
}

/**
 * What must change so that `node` is drawn: the folds above it opened, and its module switched back on.
 * Returns the same sets when nothing needs changing, so the caller can tell by reference.
 */
export function reveal(
  model: MapModel,
  node: number,
  collapsed: ReadonlySet<number>,
  hiddenModules: ReadonlySet<string>,
): { collapsed: ReadonlySet<number>; hiddenModules: ReadonlySet<string> } {
  let nextCollapsed = collapsed
  for (let at = model.parent[node]; at >= 0; at = model.parent[at]) {
    if (nextCollapsed.has(at)) {
      if (nextCollapsed === collapsed) nextCollapsed = new Set(collapsed)
      ;(nextCollapsed as Set<number>).delete(at)
    }
  }
  let nextHidden = hiddenModules
  const owner = model.moduleOf[node]
  if (owner !== '' && hiddenModules.has(owner)) {
    nextHidden = new Set(hiddenModules)
    ;(nextHidden as Set<string>).delete(owner)
  }
  return { collapsed: nextCollapsed, hiddenModules: nextHidden }
}
