import type { Clusters } from './clusters'
import type { Hierarchy } from './domains'
import type { Focus } from './focus'
import type { Route } from './path'
import { endId, type ViewLink } from './view'
import { nearestDrawn } from './viewLinks'

/**
 * A traced path lit like a focus: the nodes it passes through on screen (each part, or the node drawn nearest it
 * where it is not, `nearestDrawn`), and the lines between them.
 */
export function routeFocus(
  clusters: Clusters,
  tree: Hierarchy,
  links: readonly ViewLink[],
  route: Route,
  drawn: ReadonlySet<string>,
): Focus {
  const nodes = new Set(route.nodes.map((part) => nearestDrawn(clusters, tree, drawn, part)))
  const lit = new Set(
    links
      .filter((link) => nodes.has(endId(link.source)) && nodes.has(endId(link.target)))
      .map((link) => link.key),
  )
  return { nodes, links: lit, traced: true }
}
