import { kindOf } from './kinds'
import type { MapModel } from './model'

/** One area or domain of the scanner's graph: the parts that belong to it, and its own colour. */
export type Cluster = {
  key: string
  label: string
  members: number[]
  /** Which of the areas' colours it takes (`areaColours`): the largest areas take the most distinct ones */
  tone: number
}

export type Clusters = {
  /** The cluster each node belongs to, by position in `model.nodes` */
  clusterOf: string[]
  /**
   * The group inside its cluster each node belongs to: the branch of the area's tree it sits on (the child of the
   * area's own node above it), so a large area opens as a few readable groups rather than one tangle
   */
  groupOf: string[]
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
    .map((c, i) => ({ ...c, tone: i }))
  const groupOf = model.nodes.map((node, i) => branchOf(model, i, clusterOf[i]))
  return { clusterOf, groupOf, list, byKey: new Map(list.map((c) => [c.key, c])) }
}

/**
 * The branch of the area's tree `node` sits on: the child of the area's own node on the way up, which heads the
 * group (its hub). A part that is such a child with nothing under it, or sits outside the tree, joins the others
 * of its kind instead, so an area of many loose parts (a hundred components, say) still forms a few groups.
 */
function branchOf(model: MapModel, node: number, key: string): string {
  const area = model.index.get(key)
  if (node === area) return key
  const byKind = `${key}|kind:${kindOf(model.nodes[node].type).key}`
  if (area === undefined) return byKind
  for (let at = node; at >= 0; at = model.parent[at]) {
    // a branch that holds parts heads its own group; a loose part joins the others of its kind
    if (model.parent[at] === area)
      return at !== node || model.children[node].length > 0 ? model.nodes[at].id : byKind
  }
  return byKind
}

function labelOf(model: MapModel, key: string): string {
  if (key === OTHER_CLUSTER) return 'Other parts'
  // the site's own node is the map's root: the area of parts that hang straight off it is the site-wide one
  if (key.startsWith('site:')) return 'Site-wide'
  const own = model.index.get(key)
  return areaName(own === undefined ? key.replace(/^[a-z-]+:/, '') : model.nodes[own].name)
}

/** Words that are read letter by letter, and so are written in capitals in a name. */
const ACRONYMS = new Set(['ai', 'api', 'ci', 'cms', 'css', 'html', 'mcp', 'seo', 'ui', 'url'])

/**
 * An area's name as a name: the scanner names a few areas after their folder, in lower case, so those get a
 * capital first letter and their acronyms in capitals; a name already written with capitals is kept as it is.
 */
export function areaName(name: string): string {
  if (name !== name.toLowerCase()) return name
  const words = name.split(' ').map((w) => (ACRONYMS.has(w) ? w.toUpperCase() : w))
  const first = words[0] ?? ''
  words[0] = first.charAt(0).toUpperCase() + first.slice(1)
  return words.join(' ')
}
