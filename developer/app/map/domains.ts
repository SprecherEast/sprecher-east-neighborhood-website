import { OTHER_CLUSTER, type Clusters } from './clusters'
import { isListedType } from './kinds'
import type { MapModel } from './model'

/** One of the architecture groups, as a domain: the first ring around the map's root. */
export type Domain = {
  /** The group's key (`architecture-group:<key>` in the graph) */
  key: string
  label: string
  /** What the group is for, in a sentence, for its details */
  summary: string
  /** Its areas, largest first */
  clusters: string[]
  /** Which of the domains' colours it takes */
  tone: number
}

export type Hierarchy = {
  /** The map's one root: the site's own node */
  rootLabel: string
  rootSummary: string
  domains: Domain[]
  domainOf: Map<string, string>
  /** The part each area is named after (its own node), drawn as the area itself rather than as one of its parts */
  areaPart: Map<string, number>
  /** The domain each group node of the graph stands for: such a part is drawn as its domain, not as a part */
  groupPart: Map<number, string>
  /** The site's own node, drawn as the root; -1 where the graph has none */
  rootPart: number
  /**
   * A level with one child is folded into its parent, as a mind map does: the graph keeps it, the map does not draw
   * it. `folded` holds each area that is its domain's only one, whose parts the domain shows itself; `lifted` each
   * area that draws a single part (its document, a note's sections being listed, not drawn): another domain's area
   * is drawn as that part, straight under its domain, and a domain's only area leaves the domain with nothing to open.
   */
  folded: ReadonlySet<string>
  lifted: ReadonlyMap<string, number>
}

/** The type of the graph's group nodes (scripts/knowledge-map/groups.mjs). */
export const GROUP_NODE_TYPE = 'architecture-group'

/** A group node's place in the drawing: its rank in the model, as the scanner writes it; one with none comes last. */
const rank = (node: MapModel['nodes'][number]) => node.rank ?? Number.MAX_SAFE_INTEGER

/**
 * The root, the domains with their areas, and the part that is each area's own node. The domains are the graph's
 * group nodes, each with its own name and purpose; an area belongs to the domain of its group (`Cluster.group`).
 */
export function buildHierarchy(model: MapModel, clusters: Clusters): Hierarchy {
  const groups = model.nodes
    .filter((n) => n.type === GROUP_NODE_TYPE)
    .sort((a, b) => rank(a) - rank(b)) // stable: the graph's order within a rank
  const lists = new Map<string, string[]>(groups.map((g) => [g.group, []]))
  const domainOf = new Map<string, string>()
  for (const cluster of clusters.list) {
    if (cluster.key === OTHER_CLUSTER) continue
    lists.get(cluster.group)?.push(cluster.key)
    if (lists.has(cluster.group)) domainOf.set(cluster.key, cluster.group)
  }
  const domains = groups
    .map((g) => ({
      key: g.group,
      label: g.name,
      summary: g.summary,
      clusters: lists.get(g.group) ?? [],
    }))
    .filter((d) => d.clusters.length > 0)
    .map((d, tone) => ({ ...d, tone }))
  const areaPart = new Map<string, number>()
  for (const cluster of clusters.list) {
    const own = model.index.get(cluster.key)
    if (own !== undefined && cluster.members.includes(own)) areaPart.set(cluster.key, own)
  }
  const groupPart = new Map<number, string>()
  for (const d of domains) {
    const own = model.index.get(`${GROUP_NODE_TYPE}:${d.key}`)
    if (own !== undefined) groupPart.set(own, d.key)
  }
  const { folded, lifted } = foldSingles(model, domains, clusters, areaPart)
  const root = model.nodes.find((n) => n.type === 'site')
  return {
    rootLabel: root?.name ?? model.graph.repository.name,
    rootSummary: root?.summary ?? '',
    domains,
    domainOf,
    areaPart,
    groupPart,
    rootPart: root ? (model.index.get(root.id) ?? -1) : -1,
    folded,
    lifted,
  }
}

/**
 * The domains open down to their areas (at the opening, and after Expand all): every domain but one folded onto its
 * only area, which stays closed like the other areas, since opening it shows that area's parts.
 */
export const domainsToAreas = (tree: Pick<Hierarchy, 'domains' | 'folded'>) =>
  new Set(
    tree.domains.filter((d) => !d.clusters.every((k) => tree.folded.has(k))).map((d) => d.key),
  )

/** Whether a part is the own node of an area the map folds away (`folded`, `lifted`), so it is never drawn as itself. */
export function foldedAway(
  clusters: Clusters,
  tree: Pick<Hierarchy, 'areaPart' | 'folded' | 'lifted'>,
  part: number,
): boolean {
  const key = clusters.clusterOf[part]
  return tree.areaPart.get(key) === part && (tree.folded.has(key) || tree.lifted.has(key))
}

/** The parts an area shows when it is opened: all but its own node, which is the area itself. */
export const partsOf = (
  clusters: Clusters,
  tree: { areaPart: ReadonlyMap<string, number> },
  key: string,
) => (clusters.byKey.get(key)?.members ?? []).filter((p) => tree.areaPart.get(key) !== p)

/** The areas and parts the map folds away, each being the one child of what holds it (`Hierarchy.folded`, `lifted`). */
function foldSingles(
  model: MapModel,
  domains: readonly Domain[],
  clusters: Clusters,
  areaPart: ReadonlyMap<string, number>,
) {
  const folded = new Set<string>()
  const lifted = new Map<string, number>()
  for (const d of domains) {
    if (d.clusters.length === 1) folded.add(d.clusters[0])
    for (const key of d.clusters) {
      const parts = partsOf(clusters, { areaPart }, key).filter(
        (p) => !isListedType(model.nodes[p].type),
      )
      if (parts.length === 1) lifted.set(key, parts[0])
    }
  }
  return { folded, lifted }
}
