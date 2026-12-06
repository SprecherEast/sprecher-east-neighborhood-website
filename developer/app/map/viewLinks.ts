import type { Clusters } from './clusters'
import type { Hierarchy } from './domains'
import type { MapModel } from './model'
import { clusterId, moduleId, partId, ROOT_ID, type ViewInput, type ViewLink } from './view'

/**
 * The node drawn nearest a part: the part, else its area, else the one part its area is drawn as, else its domain,
 * else the root.
 */
export function nearestDrawn(
  clusters: Clusters,
  tree: Hierarchy,
  drawn: ReadonlySet<string>,
  part: number,
): string {
  const key = clusters.clusterOf[part]
  if (drawn.has(partId(part))) return partId(part)
  if (drawn.has(clusterId(key))) return clusterId(key)
  // an area drawn as its one part stands there for its own node
  const lone = tree.lifted.get(key)
  if (lone !== undefined && drawn.has(partId(lone))) return partId(lone)
  const domain = tree.domainOf.get(key) ?? ''
  return drawn.has(moduleId(domain)) ? moduleId(domain) : ROOT_ID
}

/**
 * The relationships between what is drawn: each end is carried up to the nearest node drawn (the part, else its
 * area, else its domain, else the root), and those between the same two nodes on one layer become one line whose
 * `count` adds them up; a pair that runs both ways is one line, marked `twoWay`. A line inside one node is dropped; the folder tree between parts is kept only inside an
 * open area, since the drill-down draws the rest of the tree itself.
 */
export function viewLinks(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  input: ViewInput,
  drawn: ReadonlySet<string>,
): ViewLink[] {
  const endOf = (part: number) =>
    input.hidden.has(clusters.clusterOf[part]) ? null : nearestDrawn(clusters, tree, drawn, part)
  const merged = new Map<string, ViewLink>()
  for (const edge of model.edges) {
    // MOCKUP (#1708): a line that breaks a rule is drawn on the To remove layer while it is on, else on its own;
    // a line to build only on the To build layer
    const layer =
      edge.status === 'to-remove' && input.layersOn.has('to-remove')
        ? 'to-remove'
        : edge.status === 'to-build'
          ? 'to-build'
          : edge.layer
    if (!input.layersOn.has(layer)) continue
    const from = endOf(edge.from)
    const to = endOf(edge.to)
    if (from === null || to === null || from === to) continue
    if (layer === 'structure' && !(from.startsWith('p') && to.startsWith('p'))) continue
    const key = `${from}|${to}|${layer}`
    // one that runs the other way too is the same line, marked two-way
    const known = merged.get(key) ?? merged.get(`${to}|${from}|${layer}`)
    if (known) {
      known.count += edge.count
      if (known.key !== key) known.twoWay = true
    } else merged.set(key, { key, source: from, target: to, layer, count: edge.count })
  }
  return [...merged.values()]
}
