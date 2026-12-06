import type { Clusters } from './clusters'
import { isListed, listerOf } from './disclosure'
import type { Hierarchy } from './domains'
import { focusIdOf } from './layers'
import type { MapModel } from './model'
import {
  clusterId,
  moduleId,
  partId,
  ROOT_ID,
  viewIdOf,
  type View,
  type ViewInput,
  type ViewLink,
} from './view'

/**
 * The node drawn nearest a part: the part, else the node it stands in (MOCKUP #1708: a folded group, the part it is
 * folded inside, the document of a section, the category of a library), else its area, else the one part its area is
 * drawn as, else its domain, else the root.
 */
export function nearestDrawn(
  clusters: Clusters,
  tree: Hierarchy,
  drawn: ReadonlySet<string>,
  part: number,
  stands?: ReadonlyMap<number, string>,
  model?: MapModel,
): string {
  const key = clusters.clusterOf[part]
  if (drawn.has(partId(part))) return partId(part)
  if (stands && model) {
    // up the tree inside the area (a section to its document first), to the first part drawn or stood in for
    for (let at = listerOf(model, part) >= 0 ? listerOf(model, part) : part; at >= 0;) {
      if (clusters.clusterOf[at] !== key) break
      if (drawn.has(partId(at))) return partId(at)
      const stand = stands.get(at)
      if (stand && drawn.has(stand)) return stand
      at = model.parent[at]
    }
  }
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
  stands?: ReadonlyMap<number, string>,
): ViewLink[] {
  const endOf = (part: number) =>
    input.hidden.has(clusters.clusterOf[part])
      ? null
      : nearestDrawn(clusters, tree, drawn, part, stands, model)
  const merged = new Map<string, ViewLink>()
  model.edges.forEach((edge, at) => {
    // MOCKUP (#1708): a line that breaks a rule is drawn on the To remove layer while it is on, else on its own;
    // a line to build only on the To build layer
    // the generated registry and the build guard are not in the total: their lines stay on their own layer
    const removes =
      edge.status === 'to-remove' &&
      input.layersOn.has('to-remove') &&
      !input.layers?.apartEdge(edge)
    const layer = removes ? 'to-remove' : edge.status === 'to-build' ? 'to-build' : edge.layer
    if (!input.layersOn.has(layer)) return
    const from = endOf(edge.from)
    const to = endOf(edge.to)
    if (from === null || to === null || from === to) return
    if (layer === 'structure' && !(from.startsWith('p') && to.startsWith('p'))) return
    // a section or a library is listed, not drawn: the tree line that holds it is not drawn either (MOCKUP #1708)
    if (layer === 'structure' && (isListed(model, edge.from) || isListed(model, edge.to))) return
    // a line to build keeps its kind (uses, implements, binds), which gives its head
    const kind = layer === 'to-build' ? edge.type : undefined
    const key = `${from}|${to}|${layer}${kind ? `:${kind}` : ''}`
    // one that runs the other way too is the same line, marked two-way
    const known = merged.get(key) ?? merged.get(`${to}|${from}|${layer}${kind ? `:${kind}` : ''}`)
    if (known) {
      known.count += edge.count
      known.edges?.push(at)
      if (known.key !== key) known.twoWay = true
    } else
      merged.set(key, {
        key,
        source: from,
        target: to,
        layer,
        count: edge.count,
        ...(kind ? { kind } : {}),
        ...(removes || kind ? { edges: [at] } : {}),
      })
  })
  return [...merged.values()]
}

/** The node the selection is lit as: an area's own part is the area; MOCKUP (#1708): a part not drawn its stand-in. */
export function standIn(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  shown: View,
  selected: number,
  picked: string | null,
) {
  const own = selected >= 0 ? viewIdOf(clusters, tree, selected) : focusIdOf(picked)
  if (selected < 0 || shown.nodes.some((n) => n.id === own)) return own
  const drawn = new Set(shown.nodes.map((n) => n.id))
  return (
    shown.stands?.get(selected) ??
    nearestDrawn(clusters, tree, drawn, selected, shown.stands, model)
  )
}
