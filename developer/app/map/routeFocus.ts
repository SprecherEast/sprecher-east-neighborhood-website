import type { Clusters } from './clusters'
import type { Focus } from './focus'
import type { Route } from './path'
import { clusterId, endId, partId, type ViewLink } from './view'

/**
 * A traced path lit like a focus: the nodes it passes through on screen (each part, or its area where the part is
 * not drawn), and the lines between them.
 */
export function routeFocus(
  clusters: Clusters,
  links: readonly ViewLink[],
  route: Route,
  drawn: ReadonlySet<string>,
): Focus {
  const nodes = new Set(
    route.nodes.map((part) =>
      drawn.has(partId(part)) ? partId(part) : clusterId(clusters.clusterOf[part]),
    ),
  )
  const lit = new Set(
    links
      .filter((link) => nodes.has(endId(link.source)) && nodes.has(endId(link.target)))
      .map((link) => link.key),
  )
  return { nodes, links: lit, traced: true }
}
