import { endId, type ViewLink, type ViewNode } from './view'

/**
 * What stays lit around the node in focus: it, its direct neighbours on screen, its ancestors up the drill-down,
 * and the lines touching it. `traced` marks a traced path, which fades what it leaves out further.
 */
export type Focus = {
  nodes: ReadonlySet<string>
  links: ReadonlySet<string>
  traced?: boolean
}

/** The drawn nodes above `id` in the drill-down (its area, domain and the root), found by walking the tree lines up. */
function ancestorsOf(links: readonly ViewLink[], id: string): string[] {
  const parentOf = new Map<string, string>()
  for (const link of links) if (link.tree) parentOf.set(endId(link.target), endId(link.source))
  const up: string[] = []
  for (let at = parentOf.get(id); at !== undefined && !up.includes(at); at = parentOf.get(at))
    up.push(at)
  return up
}

/**
 * One hop only: the node, what it links to and what links to it, its drawn ancestors, and the lines touching it.
 * Null when nothing is in focus.
 */
export function focusOf(
  links: readonly ViewLink[],
  id: string | null,
  { ancestors = true }: { ancestors?: boolean } = {},
): Focus | null {
  if (id === null) return null
  const nodes = new Set(ancestors ? [id, ...ancestorsOf(links, id)] : [id])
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

export type FocusInput = {
  /** The lines on screen */
  links: readonly ViewLink[]
  /** The ids of the nodes on screen: a hover on anything else is ignored */
  drawn: ReadonlySet<string>
  /** The node under the pointer, on the map or in a panel list */
  hovered: string | null
  /** The node picked for its details */
  selected: string | null
  /** The focus of a traced path while one is shown (`routeFocus`) */
  trace: Focus | null
}

/**
 * What is lit now. A traced path replaces everything else while it is shown; otherwise the hovered node wins over
 * the selected one (and the focus goes back to the selection when the pointer leaves), and a hover on a node that
 * is not drawn does nothing.
 */
export function resolveFocus({ links, drawn, hovered, selected, trace }: FocusInput): Focus | null {
  if (trace) return trace
  const hover = hovered !== null && drawn.has(hovered) ? hovered : null
  return focusOf(links, hover ?? selected)
}

/**
 * What the camera frames: the selected part and its direct neighbours (or a traced path), kept apart from what is lit
 * so that a hover, or the ancestors lit above a part, never move the camera or widen its close-up.
 */
export function framingFocus({
  links,
  selected,
  trace,
}: Pick<FocusInput, 'links' | 'selected' | 'trace'>): Focus | null {
  if (trace) return trace
  // MOCKUP (#1708): an opened node is framed with what it opened, whatever layers are on: the lines a layer draws
  // to far groups would otherwise pull the whole map into the frame
  const opened = links.filter((l) => l.tree && endId(l.source) === selected)
  return focusOf(opened.length > 0 ? opened : links, selected, { ancestors: false })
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
