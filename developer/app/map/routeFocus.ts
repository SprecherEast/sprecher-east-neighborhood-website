import type { Clusters } from './clusters'
import type { Focus } from './focus'
import type { Route } from './path'
import { clusterId, endId, partId, type ViewLink } from './view'

/** A traced path lit like a focus: the nodes it passes through on screen, and the lines between them. */
export function routeFocus(
  clusters: Clusters,
  links: readonly ViewLink[],
  route: Route,
  open: ReadonlySet<string>,
): Focus {
  const nodes = new Set(
    route.nodes.map((part) => {
      const key = clusters.clusterOf[part]
      return open.has(key) ? partId(part) : clusterId(key)
    }),
  )
  const lit = new Set(
    links
      .filter((link) => nodes.has(endId(link.source)) && nodes.has(endId(link.target)))
      .map((link) => link.key),
  )
  return { nodes, links: lit }
}
