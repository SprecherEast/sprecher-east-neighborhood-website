import type { Clusters } from './clusters'
import { kindOf } from './kinds'
import type { MapModel } from './model'

/** A node the graph library draws: a closed cluster, or one part of an open one. */
export type ViewNode = {
  id: string
  /** The part's position in `model.nodes`; -1 for a closed cluster */
  part: number
  cluster: string
  /** The branch of its area's tree a part sits on (`Clusters.groupOf`); the cluster's key for a closed cluster */
  group: string
  label: string
  kind: string
  /** A part that heads its group in an open area (the branch the others hang from), so the group is named after it */
  hub?: boolean
  /** The colour of the area it belongs to: a closed cluster is drawn in it, an open one's parts sit on a ground of it */
  tone: number
  /** Parts a closed cluster holds; 1 for a part */
  size: number
  radius: number
  // positions and pins, which the graph library reads and writes
  x?: number
  y?: number
  z?: number
  fx?: number
  fy?: number
  fz?: number
}

/** A line the graph library draws, from the part that depends to the part it depends on. */
export type ViewLink = {
  key: string
  source: string | ViewNode
  target: string | ViewNode
  layer: string
  /** How many relationships the line stands for */
  count: number
}

export type View = { nodes: ViewNode[]; links: ViewLink[] }

export type ViewInput = {
  /** Clusters shown part by part */
  open: ReadonlySet<string>
  /** Clusters switched off */
  hidden: ReadonlySet<string>
  /** Relationship layers switched on */
  layersOn: ReadonlySet<string>
}

export const partId = (part: number) => `p${part}`
export const clusterId = (key: string) => `c:${key}`

/** The end id of a link, before or after the graph library swaps ids for the node objects. */
export const endId = (end: string | ViewNode) => (typeof end === 'string' ? end : end.id)

/** A closed cluster grows with the square root of what it holds; a part with how many links it has, a little. */
export function clusterRadius(size: number): number {
  return 7 + 2.4 * Math.sqrt(size)
}
export function partRadius(degree: number): number {
  return Math.min(10, 4 + 1.1 * Math.sqrt(degree))
}

/**
 * What the map shows: every switched-on cluster as one node, or its parts when it is open. A relationship into a
 * closed cluster is carried to the cluster, and those between the same two nodes on one layer become one line
 * whose `count` adds them up. Structure lines are kept only between two parts, so the overview shows how areas
 * depend on each other rather than the folder tree.
 */
export function buildView(model: MapModel, clusters: Clusters, input: ViewInput): View {
  const nodes: ViewNode[] = []
  for (const cluster of clusters.list) {
    if (input.hidden.has(cluster.key)) continue
    if (!input.open.has(cluster.key)) {
      nodes.push({
        id: clusterId(cluster.key),
        part: -1,
        cluster: cluster.key,
        group: cluster.key,
        label: cluster.label,
        kind: 'area',
        tone: cluster.tone,
        size: cluster.members.length,
        radius: clusterRadius(cluster.members.length),
      })
      continue
    }
    for (const part of cluster.members) {
      const node = model.nodes[part]
      nodes.push({
        id: partId(part),
        part,
        cluster: cluster.key,
        group: clusters.groupOf[part],
        hub: clusters.groupOf[part] === node.id && node.id !== cluster.key ? true : undefined,
        label: node.name,
        kind: kindOf(node.type).key,
        tone: cluster.tone,
        size: 1,
        radius: partRadius(model.incident[part].length),
      })
    }
  }
  return { nodes, links: viewLinks(model, clusters, input) }
}

function viewLinks(model: MapModel, clusters: Clusters, input: ViewInput): ViewLink[] {
  const endOf = (part: number) => {
    const key = clusters.clusterOf[part]
    if (input.hidden.has(key)) return null
    return input.open.has(key) ? partId(part) : clusterId(key)
  }
  const merged = new Map<string, ViewLink>()
  for (const edge of model.edges) {
    if (!input.layersOn.has(edge.layer)) continue
    const from = endOf(edge.from)
    const to = endOf(edge.to)
    if (from === null || to === null || from === to) continue
    if (edge.layer === 'structure' && (from.startsWith('c:') || to.startsWith('c:'))) continue
    const key = `${from}|${to}|${edge.layer}`
    const known = merged.get(key)
    if (known) known.count += edge.count
    else merged.set(key, { key, source: from, target: to, layer: edge.layer, count: edge.count })
  }
  return [...merged.values()]
}

/**
 * Carries positions over from the nodes drawn before, so the map does not jump when it changes: a node seen
 * before keeps its place and pin; a part that has just appeared starts where its cluster stood, a little apart
 * from its neighbours, so an opened cluster unfolds in place; a cluster just closed starts where its parts were.
 */
export function carryPositions(previous: ReadonlyMap<string, ViewNode>, next: ViewNode[]): void {
  const centres = clusterCentres(previous)
  next.forEach((node, i) => {
    const before = previous.get(node.id)
    if (before?.x !== undefined) {
      Object.assign(node, { x: before.x, y: before.y, z: before.z })
      Object.assign(node, { fx: before.fx, fy: before.fy, fz: before.fz })
      return
    }
    const centre = centres.get(node.cluster)
    if (!centre) return
    const angle = i * 2.399963 // the golden angle spreads the new parts evenly around the spot
    const spread = node.part >= 0 ? centre.radius * 0.8 : 0
    node.x = centre.x + Math.cos(angle) * spread
    node.y = centre.y + Math.sin(angle) * spread
    node.z = centre.z + Math.sin(angle * 2) * spread
  })
}

/** Where each cluster stood: its own node, or the middle of its parts, with the room it took. */
function clusterCentres(previous: ReadonlyMap<string, ViewNode>) {
  const sums = new Map<string, { x: number; y: number; z: number; n: number; radius: number }>()
  for (const node of previous.values()) {
    if (node.x === undefined) continue
    const sum = sums.get(node.cluster) ?? { x: 0, y: 0, z: 0, n: 0, radius: node.radius }
    sum.x += node.x
    sum.y += node.y ?? 0
    sum.z += node.z ?? 0
    sum.n += 1
    sum.radius = Math.max(sum.radius, node.radius)
    sums.set(node.cluster, sum)
  }
  return new Map(
    [...sums].map(([key, s]) => [
      key,
      { x: s.x / s.n, y: s.y / s.n, z: s.z / s.n, radius: s.radius },
    ]),
  )
}
