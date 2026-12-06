import { kindOf } from './kinds'
import type { MapModel } from './model'

/** One area or domain of the scanner's graph: the parts that belong to it, and its own colour. */
export type Cluster = {
  key: string
  label: string
  members: number[]
  /** The architecture group the area sits in (`MapNode.group`): its domain on the map; '' for the roots' own cluster */
  group: string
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
  /** MOCKUP (#1708): the target ports of each area, kept out of its parts and counts; drawn behind the To build switch */
  ports: Map<string, number[]>
}

/** The site's own node and the group nodes: the map's roots, which no area holds and no domain draws. */
export const OTHER_CLUSTER = 'other'

/** The key of the parts a group holds outside any area, so none is left loose; the roots keep `OTHER_CLUSTER`. */
const looseKey = (group: string) => `${OTHER_CLUSTER}:${group}`

/** A part of the scanner's graph that is a root of the map and no part of an area. */
const isRoot = (type: string) => type === 'site' || type === 'architecture-group'

/**
 * Groups the parts by the area the scanner gave them (`module`). A part with none joins the nearest group above
 * it in the tree, or the group its own id names (a module's own node); anything left is in "Other parts".
 */
export function buildClusters(model: MapModel): Clusters {
  const keys = new Set(model.moduleOf.filter((key) => key !== ''))
  const byArea = model.nodes.map((node, i) => {
    if (isRoot(node.type)) return OTHER_CLUSTER
    if (node.module !== '') return node.module
    if (keys.has(node.id)) return node.id
    for (let at = model.parent[i]; at >= 0; at = model.parent[at]) {
      if (keys.has(model.nodes[at].id)) return model.nodes[at].id
      if (model.moduleOf[at] !== '') return model.moduleOf[at]
    }
    return looseKey(node.group)
  })
  const clusterOf = splitByGroup(model, byArea)
  const members = new Map<string, number[]>()
  const ports = new Map<string, number[]>()
  clusterOf.forEach((key, i) => {
    if (model.nodes[i].type === 'port') {
      ports.set(key, [...(ports.get(key) ?? []), i])
      return
    }
    const parts = members.get(key)
    if (parts) parts.push(i)
    else members.set(key, [i])
  })
  const list = [...members]
    .map(([key, parts]) => ({
      key,
      label: labelOf(model, key),
      members: parts,
      group: groupOfCluster(model, key, parts),
    }))
    .sort((a, b) => b.members.length - a.members.length || a.label.localeCompare(b.label))
    .map((c, i) => ({ ...c, tone: i }))
  const groupOf = model.nodes.map((node, i) => {
    // an area's own node is the one the scanner named it after, when that node is one of its parts
    const own = model.index.get(clusterOf[i])
    return branchOf(
      model,
      i,
      clusterOf[i],
      own !== undefined && clusterOf[own] === clusterOf[i] ? own : undefined,
    )
  })
  return { clusterOf, groupOf, list, byKey: new Map(list.map((c) => [c.key, c])), ports }
}

/**
 * An area holds the parts of one group. The few that hold parts of two (the site-wide routes and endpoints, which
 * the model puts in the app shell and in platform services) are split into one area per group, so each part is
 * under the domain of its own group.
 */
function splitByGroup(model: MapModel, byArea: string[]): string[] {
  const groups = new Map<string, Set<string>>()
  byArea.forEach((key, i) => {
    const set = groups.get(key) ?? new Set<string>()
    groups.set(key, model.nodes[i].group ? set.add(model.nodes[i].group) : set)
  })
  return byArea.map((key, i) =>
    key !== OTHER_CLUSTER && (groups.get(key)?.size ?? 0) > 1
      ? `${key}|${model.nodes[i].group}`
      : key,
  )
}

/** The group of an area: its own node's, else the group of its first part. */
function groupOfCluster(model: MapModel, key: string, parts: number[]): string {
  const own = model.index.get(key)
  return model.nodes[own !== undefined && parts.includes(own) ? own : parts[0]].group
}

/**
 * The branch of the area's tree `node` sits on: the child of the area's own node on the way up, which heads the
 * group (its hub). A part that is such a child with nothing under it, or sits outside the tree, joins the others
 * of its kind instead, so an area of many loose parts (a hundred components, say) still forms a few groups.
 */
function branchOf(model: MapModel, node: number, key: string, area: number | undefined): string {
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

/**
 * Areas the map names apart from their note, where the note's name is a group's (decision 0026's vocabulary keeps
 * "Platform services" and "App shell" for the groups; `src/platform/service/` is the one service helper of decision
 * 0016, `src/app/` the shell's routes and layouts).
 */
const AREA_NAMES: Record<string, string> = {
  'platform-area:service': 'Service helper',
  // the app shell's own routes and layouts (decision 0026, 1.6); the group keeps the name "App shell"
  'feature:app': 'Routes and layouts',
}

/** The two halves of the site-wide area, by group, named by what each holds: the shell's pages and files, the services' API endpoints. */
const SITE_WIDE: Record<string, string> = {
  shell: 'Site-wide routes',
  services: 'Site-wide API endpoints',
}

function labelOf(model: MapModel, key: string): string {
  if (key === OTHER_CLUSTER || key.startsWith(`${OTHER_CLUSTER}:`)) return 'Other parts'
  const [area, group] = key.split('|')
  // the site's own node is the map's root: the area of parts that hang straight off it is the site-wide one
  const site = area.startsWith('site:')
  if (group !== undefined) {
    if (site && SITE_WIDE[group]) return SITE_WIDE[group]
    // any other area split in two is told apart by its domain
    const domain = model.nodes[model.index.get(`architecture-group:${group}`) ?? -1]?.name ?? group
    return `${labelOf(model, area)} in ${domain}`
  }
  if (site) return 'Site-wide'
  if (AREA_NAMES[key]) return AREA_NAMES[key]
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
