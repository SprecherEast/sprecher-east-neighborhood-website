import { boundsOf, type Points } from './arrange'
import type { Bounds } from './camera'
import type { MapModel, ModelEdge } from './model'
import { moduleTokens, type StyleToken } from './style'

/** How many parts sit inside each node, at any depth: a folded group is drawn larger the more it holds. */
export function descendantCounts(model: MapModel): Int32Array {
  const counts = new Int32Array(model.nodes.length)
  for (let i = 0; i < model.nodes.length; i++) {
    for (let at = model.parent[i]; at >= 0; at = model.parent[at]) counts[at]++
  }
  return counts
}

/** The nearest drawn node at or above `node` in the tree, or -1 when none is drawn. */
function drawnAncestor(model: MapModel, shown: readonly boolean[], node: number): number {
  for (let at = node; at >= 0; at = model.parent[at]) if (shown[at]) return at
  return -1
}

/**
 * The lines on screen. A relationship whose end is folded away is carried up to the group that holds it, so a
 * folded map still shows how its groups connect; relationships that end up joining one node to itself are dropped,
 * and those that end up between the same two nodes on the same layer become one line whose `count` adds them up.
 * Structure lines are kept only between two drawn nodes.
 */
export function liftEdges(
  model: MapModel,
  shown: readonly boolean[],
  layersOn: ReadonlySet<string>,
): ModelEdge[] {
  const merged = new Map<string, ModelEdge>()
  const out: ModelEdge[] = []
  for (const edge of model.edges) {
    if (!layersOn.has(edge.layer)) continue
    if (edge.layer === 'structure') {
      if (shown[edge.from] && shown[edge.to]) out.push(edge)
      continue
    }
    const from = drawnAncestor(model, shown, edge.from)
    const to = drawnAncestor(model, shown, edge.to)
    if (from < 0 || to < 0 || from === to) continue
    if (from === edge.from && to === edge.to) {
      out.push(edge)
      continue
    }
    const key = `${from}|${to}|${edge.layer}`
    const known = merged.get(key)
    if (known) known.count += edge.count
    else {
      const lifted = { ...edge, from, to, via: [] }
      merged.set(key, lifted)
      out.push(lifted)
    }
  }
  return out
}

/** The nodes joined to `node` by the lines on screen, each once. */
export function linkedTo(edges: readonly ModelEdge[], node: number): number[] {
  const out = new Set<number>()
  for (const edge of edges) {
    if (edge.from === node) out.add(edge.to)
    else if (edge.to === node) out.add(edge.from)
  }
  return [...out]
}

export type Vocabulary = {
  /** Node types on screen with how many of each, in alphabetical order */
  types: Map<string, number>
  /** Relationship layers on screen with how many lines of each */
  layers: Map<string, number>
}

/** What the legend shows: only the kinds of node and line that are on screen now, with their counts. */
export function visibleVocabulary(
  model: MapModel,
  shown: readonly boolean[],
  edges: readonly ModelEdge[],
): Vocabulary {
  const types = new Map<string, number>()
  model.nodes.forEach((node, i) => {
    if (shown[i]) types.set(node.type, (types.get(node.type) ?? 0) + 1)
  })
  const layers = new Map<string, number>()
  for (const edge of edges) layers.set(edge.layer, (layers.get(edge.layer) ?? 0) + 1)
  return {
    types: new Map([...types].sort(([a], [b]) => a.localeCompare(b))),
    layers,
  }
}

/** A node's radius from its type's size and how many parts it holds: a little larger per doubling, at most twice. */
export function importanceRadius(base: number, descendants: number): number {
  return Math.min(base * 2, base * (1 + 0.15 * Math.log2(1 + descendants)))
}

const territoryColours = new WeakMap<MapModel, Map<string, StyleToken>>()

/** Each module's colour on the map (its territory, its groups' rings, its switch), worked out once per model. */
export function territoriesOf(model: MapModel): ReadonlyMap<string, StyleToken> {
  const known = territoryColours.get(model)
  if (known) return known
  const made = moduleTokens(model.modules.map((m) => m.key))
  territoryColours.set(model, made)
  return made
}

/** The `count` drawn parts linked to `node` that lie nearest to it, nearest first: what a close-up of it frames. */
export function nearestLinked(
  edges: readonly ModelEdge[],
  shown: readonly boolean[],
  points: Points,
  node: number,
  count: number,
): number[] {
  const away = (i: number) => Math.hypot(points.x[i] - points.x[node], points.y[i] - points.y[node])
  return linkedTo(edges, node)
    .filter((i) => shown[i])
    .sort((p, q) => away(p) - away(q))
    .slice(0, count)
}

/** The box around the nodes (all drawn ones when none are given), widened by the biggest one's size and room for a name. */
export function framedBounds(
  points: Points,
  shown: readonly boolean[],
  radii: ArrayLike<number> | undefined,
  ids?: readonly number[],
): Bounds {
  const b = boundsOf(points, shown, ids)
  let biggest = 0
  const among = ids ?? shown.flatMap((on, i) => (on ? [i] : []))
  for (const i of among) biggest = Math.max(biggest, radii?.[i] ?? 0)
  const pad = biggest + 12
  return { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad + 18 }
}
