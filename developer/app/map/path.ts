import type { MapModel, ModelEdge } from './model'

export type Route = { nodes: number[]; edges: number[] }

/**
 * The fewest relationships between two nodes, followed in either direction (breadth first, so the same
 * graph always gives the same route). `allow` limits which relationships may be followed; null when
 * there is no route.
 */
export function shortestPath(
  model: MapModel,
  from: number,
  to: number,
  allow: (edge: ModelEdge) => boolean = () => true,
): Route | null {
  if (from === to) return { nodes: [from], edges: [] }
  const cameFrom = new Map<number, { node: number; edge: number }>()
  const seen = new Set([from])
  let frontier = [from]
  while (frontier.length > 0) {
    const next: number[] = []
    for (const at of frontier) {
      for (const edgeIndex of model.incident[at]) {
        const edge = model.edges[edgeIndex]
        if (!allow(edge)) continue
        const other = edge.from === at ? edge.to : edge.from
        if (seen.has(other)) continue
        seen.add(other)
        cameFrom.set(other, { node: at, edge: edgeIndex })
        if (other === to) return rebuild(cameFrom, from, to)
        next.push(other)
      }
    }
    frontier = next
  }
  return null
}

function rebuild(
  cameFrom: Map<number, { node: number; edge: number }>,
  from: number,
  to: number,
): Route {
  const nodes = [to]
  const edges: number[] = []
  for (let at = to; at !== from;) {
    const step = cameFrom.get(at)
    if (!step) break
    edges.unshift(step.edge)
    nodes.unshift(step.node)
    at = step.node
  }
  return { nodes, edges }
}
