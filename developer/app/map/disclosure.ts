import type { Clusters } from './clusters'
import { partsOf, type Hierarchy } from './domains'
import { isListedType, typeTag } from './kinds'
import { foundationOf } from './foundation'
import type { MapModel } from './model'
import { revealable, type Reveal } from './reveal'

/**
 * Progressive disclosure (the owner's decision of 2026-12-06 on #1753). Opening a node shows one level
 * of what it holds, at most about a dozen nodes; more folds into a named group whose full list is in the details.
 * A note's sections and a category's libraries are never drawn: their document or category lists them.
 */

/** The most nodes one opened node shows; past it, what it holds folds into named groups. */
export const VIEW_CAP = 12

/** A group of parts folded into one node, listed in full in the details. */
export type Fold = { id: string; label: string; type: string; members: number[] }

/** One thing an opened node shows: a part, or a folded group. */
export type Entry = { part: number } | { fold: Fold }

/** Whether a part is listed in a panel (its document's or its category's) rather than drawn. */
export const isListed = (model: MapModel, part: number) => isListedType(model.nodes[part].type)

/**
 * The part that lists a listed part: the note a section belongs to (named in the section's id), else the part
 * above it in the tree (a library's category). -1 for a part that is drawn.
 */
export function listerOf(model: MapModel, part: number): number {
  const node = model.nodes[part]
  if (!isListedType(node.type)) return -1
  if (node.type === 'business-rule') {
    const note = model.index.get(`note:${node.id.slice('business-rule:'.length).split('#')[0]}`)
    if (note !== undefined) return note
  }
  return model.parent[part]
}

/**
 * What each part a lister lists: the sections of each note and the libraries of each category, in the graph's order;
 * a library of the foundation is listed by the foundation (`foundation.ts`), not by its category.
 */
export function listedBy(model: MapModel): Map<number, number[]> {
  const out = new Map<number, number[]>()
  const foundation = foundationOf(model)
  model.nodes.forEach((_, i) => {
    if (foundation.has(i)) return
    const at = listerOf(model, i)
    if (at >= 0) out.set(at, [...(out.get(at) ?? []), i])
  })
  return out
}

/** The tree of an area as the map draws it: each drawable part under the nearest drawable part above it (-1: the area). */
export type AreaTree = {
  /** The drawable parts of the area, as the switches allow */
  parts: number[]
  /** Each drawable part's container: the nearest drawable part above it in the area, or -1 for the area itself */
  containerOf: Map<number, number>
  /** The drawable parts each container holds directly (-1: the area's own top level) */
  childrenOf: Map<number, number[]>
}

export function areaTree(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  key: string,
  reveal: Reveal,
): AreaTree {
  const foundation = foundationOf(model)
  // a category whose every library is in the foundation has nothing left to list: it is not drawn
  const emptied = (p: number) =>
    model.children[p].length > 0 && model.children[p].every((c) => foundation.has(c))
  const parts = partsOf(clusters, tree, key).filter(
    (p) => !isListed(model, p) && !emptied(p) && revealable(model, p, reveal),
  )
  const set = new Set(parts)
  const containerOf = new Map<number, number>()
  const childrenOf = new Map<number, number[]>()
  for (const p of parts) {
    let at = model.parent[p]
    while (at >= 0 && !set.has(at) && clusters.clusterOf[at] === key) at = model.parent[at]
    const c = at >= 0 && set.has(at) ? at : -1
    containerOf.set(p, c)
    childrenOf.set(c, [...(childrenOf.get(c) ?? []), p])
  }
  return { parts, containerOf, childrenOf }
}

/** Every drawable part under `part` in an area's tree, at any depth. */
export function descendantsOf(t: AreaTree, part: number): number[] {
  const out: number[] = []
  const stack = [...(t.childrenOf.get(part) ?? [])]
  for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
    out.push(at)
    stack.push(...(t.childrenOf.get(at) ?? []))
  }
  return out
}

/** A word's plural, by the common English rules: a process, processes; a category, categories; parts stay parts. */
export const plural = (word: string) =>
  /(ss|sh|ch|x)$/.test(word)
    ? `${word}es`
    : /[^aeiou]y$/.test(word)
      ? `${word.slice(0, -1)}ies`
      : word.endsWith('s')
        ? word
        : `${word}s`
/** A count with its word: `1 violation`, `2 violations`, `3 categories`. */
export const counted = (n: number, word: string) => `${n} ${n === 1 ? word : plural(word)}`
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/**
 * What an opened node shows of `children`, at most `cap` entries. While there are too many, a type of leaves (pages,
 * documents: parts that hold none) folds whole into a group named by what it holds ("Pages"), the largest first, as
 * long as the view keeps at least half the cap and never only that group: the structure (layers, folders) is never
 * folded whole. If that is not enough, the most connected parts stay and the rest fold into "N more <type>". Every
 * folded group opens one level on the map. `weight` ranks parts by how connected they are; `owner` names the ids.
 */
export function foldEntries(
  model: MapModel,
  children: readonly number[],
  weight: (part: number) => number,
  owner: string,
  cap = VIEW_CAP,
  /** Whether a part holds parts of its own (a layer, a folder): a type of those is the structure, folded last */
  holds: (part: number) => boolean = () => false,
  /** The word for a set of parts, where their type's own word is not it (library categories, not folders) */
  noun: (members: readonly number[]) => string | undefined = () => undefined,
): Entry[] {
  if (children.length <= cap) return children.map((part) => ({ part }))
  const byType = new Map<string, number[]>()
  for (const p of children) {
    const type = model.nodes[p].type
    byType.set(type, [...(byType.get(type) ?? []), p])
  }
  const folds: Fold[] = []
  let loose = [...children]
  // the leaves (pages, components, documents) fold before the structure (layers, folders), the largest first
  const structural = (members: number[]) => members.some(holds)
  const buckets = [...byType].sort(
    (a, b) => Number(structural(a[1])) - Number(structural(b[1])) || b[1].length - a[1].length,
  )
  for (const [type, members] of buckets) {
    if (loose.length + folds.length <= cap) break
    // never a single part, never the structure, and never so much that the view keeps under half the cap
    const left = loose.length - members.length + folds.length + 1
    if (members.length < 2 || structural(members) || left < cap / 2) continue
    folds.push({
      id: `f:${owner}|${type}`,
      label: capital(noun(members) ?? plural(typeTag(type))),
      type,
      members,
    })
    loose = loose.filter((p) => !members.includes(p))
  }
  if (loose.length + folds.length > cap) {
    const ranked = [...loose].sort((a, b) => weight(b) - weight(a) || a - b)
    const keep = ranked.slice(0, cap - 1 - folds.length)
    const rest = ranked.slice(keep.length)
    const types = [...new Set(rest.map((p) => model.nodes[p].type))]
    const type = types.length === 1 ? types[0] : ''
    // a mixed set is named by its two types ("guidelines and folders"); more than two are parts
    const words = types.length <= 2 ? types.map((t) => plural(typeTag(t))).join(' and ') : 'parts'
    folds.push({
      id: `f:${owner}|more`,
      label: `${rest.length} more ${noun(rest) ?? words}`,
      type,
      members: rest,
    })
    loose = keep
  }
  return [...loose.map((part) => ({ part })), ...folds.map((fold) => ({ fold }))]
}

/**
 * The size of a set of parts as the map draws it: the parts drawn, and apart from them what is only
 * listed (a note's sections; a category's libraries, then the categories by their name).
 */
export function sizeTiles(model: MapModel, parts: readonly number[]) {
  const listed = parts.filter((p) => isListed(model, p))
  const drawn = parts.length - listed.length
  if (listed.length === 0) return [{ label: 'parts', value: drawn }]
  if (listed.every((p) => model.nodes[p].type === 'library'))
    return [
      { label: 'libraries', value: listed.length },
      { label: 'categories', value: drawn },
    ]
  return [
    { label: 'parts', value: drawn },
    { label: 'sections', value: listed.length },
  ]
}
