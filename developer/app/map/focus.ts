import { endId, type ViewLink, type ViewNode } from './view'

/** What stays lit around the node in focus: it, its direct neighbours on screen, and the lines to them. */
export type Focus = { nodes: ReadonlySet<string>; links: ReadonlySet<string> }

/** One hop only: the node, what it links to and what links to it, and those lines. Null when nothing is in focus. */
export function focusOf(links: readonly ViewLink[], id: string | null): Focus | null {
  if (id === null) return null
  const nodes = new Set([id])
  const lit = new Set<string>()
  for (const link of links) {
    const from = endId(link.source)
    const to = endId(link.target)
    if (from !== id && to !== id) continue
    nodes.add(from)
    nodes.add(to)
    lit.add(link.key)
  }
  return { nodes, links: lit }
}

/** The details list at most this many neighbours each way at first; the rest wait behind "+N more". */
export const NEIGHBOUR_LIMIT = 12

export type Vocabulary = {
  /** Kinds of node in scope, with how many of each */
  kinds: Map<string, number>
  /** Relationship layers in scope, with how many lines of each */
  layers: Map<string, number>
  /** What the legend explains: the part in focus, the open clusters, or the overview (folded away) */
  scope: 'focus' | 'cluster' | 'overview'
}

/**
 * What the legend names: only the kinds and line types around the part in focus; with none, those of the open
 * clusters; with no cluster open, those of the overview, which the legend keeps folded since the clusters are
 * named on the map.
 */
export function legendVocabulary(
  nodes: readonly ViewNode[],
  links: readonly ViewLink[],
  focus: Focus | null,
  open: ReadonlySet<string>,
): Vocabulary {
  const scope = focus ? 'focus' : open.size > 0 ? 'cluster' : 'overview'
  const inScope = (node: ViewNode) =>
    focus ? focus.nodes.has(node.id) : scope === 'cluster' ? open.has(node.cluster) : true
  const kinds = new Map<string, number>()
  const ids = new Set<string>()
  for (const node of nodes) {
    if (!inScope(node)) continue
    ids.add(node.id)
    kinds.set(node.kind, (kinds.get(node.kind) ?? 0) + 1)
  }
  const layers = new Map<string, number>()
  for (const link of links) {
    const lit = focus
      ? focus.links.has(link.key)
      : ids.has(endId(link.source)) || ids.has(endId(link.target))
    if (lit) layers.set(link.layer, (layers.get(link.layer) ?? 0) + 1)
  }
  return { kinds, layers, scope }
}
