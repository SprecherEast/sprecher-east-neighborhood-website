import type { MapModel } from './model'
import { NODE_TOKENS, type StyleToken } from './style'

/** One area or domain of the scanner's graph: the parts that belong to it, and its own colour. */
export type Cluster = {
  key: string
  label: string
  members: number[]
  /** The area's own colour on the map, its switch and the soft ground under its parts when open */
  tone: StyleToken
}

export type Clusters = {
  /** The cluster each node belongs to, by position in `model.nodes` */
  clusterOf: string[]
  /** Every cluster, largest first, then by name */
  list: Cluster[]
  byKey: Map<string, Cluster>
}

/** Parts the scanner placed in no area and that sit under none: kept together rather than left loose. */
export const OTHER_CLUSTER = 'other'

/**
 * Groups the parts by the area the scanner gave them (`module`). A part with none joins the nearest group above
 * it in the tree, or the group its own id names (a module's own node); anything left is in "Other parts".
 */
export function buildClusters(model: MapModel): Clusters {
  const keys = new Set(model.moduleOf.filter((key) => key !== ''))
  const clusterOf = model.nodes.map((node, i) => {
    if (node.module !== '') return node.module
    if (keys.has(node.id)) return node.id
    for (let at = model.parent[i]; at >= 0; at = model.parent[at]) {
      if (keys.has(model.nodes[at].id)) return model.nodes[at].id
      if (model.moduleOf[at] !== '') return model.moduleOf[at]
    }
    return OTHER_CLUSTER
  })
  const members = new Map<string, number[]>()
  clusterOf.forEach((key, i) => {
    const parts = members.get(key)
    if (parts) parts.push(i)
    else members.set(key, [i])
  })
  const list = [...members]
    .map(([key, parts]) => ({ key, label: labelOf(model, key), members: parts }))
    .sort((a, b) => b.members.length - a.members.length || a.label.localeCompare(b.label))
    // the largest areas take the colours first, so the ones a reader sees most never share one
    .map((c, i) => ({ ...c, tone: NODE_TOKENS[i % NODE_TOKENS.length] }))
  return { clusterOf, list, byKey: new Map(list.map((c) => [c.key, c])) }
}

function labelOf(model: MapModel, key: string): string {
  if (key === OTHER_CLUSTER) return 'Other parts'
  const own = model.index.get(key)
  return own === undefined ? key.replace(/^[a-z-]+:/, '') : model.nodes[own].name
}
