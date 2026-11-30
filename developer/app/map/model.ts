import type { MapEdge, MapGraph, MapNode } from './types'

/** A relationship with its ends as positions in `MapModel.nodes`. */
export type ModelEdge = Omit<MapEdge, 'from' | 'to'> & { from: number; to: number }

export type MapModule = { key: string; label: string; count: number }

/** The graph as the map works with it: positions instead of ids, the tree and the neighbours at hand. */
export type MapModel = {
  graph: MapGraph
  nodes: MapNode[]
  index: Map<string, number>
  /** The `contains` parent of each node, or -1 for the root */
  parent: Int32Array
  children: number[][]
  /** Steps from the root along `contains` */
  depth: Int32Array
  edges: ModelEdge[]
  /** For each node, the positions in `edges` of every relationship that touches it */
  incident: number[][]
  /** The module or area each node belongs to ('' for the roots, which no switch hides) */
  moduleOf: string[]
  modules: MapModule[]
}

/** Builds the model once per graph. A relationship whose end is not a node is dropped. */
export function buildModel(graph: MapGraph): MapModel {
  const nodes = graph.nodes
  const index = new Map(nodes.map((node, i) => [node.id, i]))
  const edges: ModelEdge[] = []
  for (const edge of graph.edges) {
    const from = index.get(edge.from)
    const to = index.get(edge.to)
    if (from !== undefined && to !== undefined) edges.push({ ...edge, from, to })
  }
  const parent = new Int32Array(nodes.length).fill(-1)
  const children: number[][] = nodes.map(() => [])
  const incident: number[][] = nodes.map(() => [])
  edges.forEach((edge, i) => {
    incident[edge.from].push(i)
    incident[edge.to].push(i)
    if (edge.type === 'contains' && parent[edge.to] === -1) {
      parent[edge.to] = edge.from
      children[edge.from].push(edge.to)
    }
  })
  const depth = new Int32Array(nodes.length)
  const walk = (start: number) => {
    const stack = [start]
    for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
      for (const child of children[at]) {
        depth[child] = depth[at] + 1
        stack.push(child)
      }
    }
  }
  nodes.forEach((_, i) => {
    if (parent[i] === -1) walk(i)
  })
  const moduleOf = nodes.map((node) => node.module)
  const counts = new Map<string, number>()
  for (const key of moduleOf) if (key !== '') counts.set(key, (counts.get(key) ?? 0) + 1)
  const modules = [...counts].map(([key, count]) => ({
    key,
    label: nodes[index.get(key) ?? -1]?.name ?? key.replace(/^[a-z-]+:/, ''),
    count,
  }))
  modules.sort((a, b) => a.label.localeCompare(b.label))
  return { graph, nodes, index, parent, children, depth, edges, incident, moduleOf, modules }
}

export type VisibilityInput = {
  /** Nodes whose descendants are folded away */
  collapsed: ReadonlySet<number>
  /** Module keys switched off */
  hiddenModules: ReadonlySet<string>
}

/** Which nodes are drawn: not under a collapsed node, and not in a module that is switched off. */
export function visibility(model: MapModel, input: VisibilityInput): boolean[] {
  const shown = new Array<boolean>(model.nodes.length).fill(false)
  const visit = (start: number) => {
    const stack = [start]
    for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
      if (input.hiddenModules.has(model.moduleOf[at])) continue
      shown[at] = true
      if (input.collapsed.has(at)) continue
      stack.push(...model.children[at])
    }
  }
  model.nodes.forEach((_, i) => {
    if (model.parent[i] === -1) visit(i)
  })
  return shown
}

/**
 * The nodes joined to `node` by the tree or by a relationship on a layer that is switched on (and, when `shown` is
 * given, drawn), in the order the relationships are listed. Never includes the node itself.
 */
export function neighboursOf(
  model: MapModel,
  node: number,
  layersOn: ReadonlySet<string>,
  shown?: readonly boolean[],
): number[] {
  const out: number[] = []
  for (const edgeIndex of model.incident[node]) {
    const edge = model.edges[edgeIndex]
    if (edge.layer !== 'structure' && !layersOn.has(edge.layer)) continue
    const other = edge.from === node ? edge.to : edge.from
    if (!shown || shown[other]) out.push(other)
  }
  return out
}
