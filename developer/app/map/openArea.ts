import type { Clusters } from './clusters'
import { areaTree, descendantsOf, foldEntries, listedBy, VIEW_CAP } from './disclosure'
import type { Domain, Hierarchy } from './domains'
import { kindOf } from './kinds'
import type { MapModel } from './model'
import type { ViewInput, ViewNode } from './view'
import { CLUSTER_RADIUS, node, partNode } from './viewNode'

/** The area being opened: its key and name, its domain, and the node its parts hang from. */
type Opened = { key: string; label: string; domain: Domain; parent: string }

/** The words for a folded set where its type's own word is not the reader's: pages, library categories. */
export const NOUNS: Record<string, string> = { screen: 'pages' }

/** A part's name inside its own open area: without the area's name before it ("Use cases", not "Accounts: Use cases"). */
export const shortName = (name: string, area: string) =>
  name.startsWith(`${area}: `) ? name.slice(area.length + 2) : name

/**
 * MOCKUP (#1708, the owner's decision of 2026-12-06 on #1753): what an open area draws, one level of its tree at a
 * time: at most `VIEW_CAP` nodes for each opened node, the rest folded into named groups. A part with parts inside
 * it, and a folded group, shows its count and opens one level more; a library category shows its libraries' count
 * and lists them. The way down to a part drawn whatever (the selection, a traced route) opens by itself, so a part
 * picked in a list is drawn in its place and still opens. Each node is handed to `hang` with the node it hangs from;
 * returns the parts drawn.
 */
export function placeOpenArea(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  { key, label, domain, parent }: Opened,
  input: Pick<ViewInput, 'reveal' | 'partsOpen' | 'foldsOpen' | 'extra'>,
  hang: (n: ViewNode, under: string) => void,
): number[] {
  const placed: number[] = []
  const listed = listedBy(model)
  // how connected a part is, its listed parts (a category's libraries) included: the most connected stay drawn
  const weight = (part: number) =>
    model.incident[part].length +
    (listed.get(part) ?? []).reduce((sum, p) => sum + model.incident[p].length, 0)
  const noun = (members: readonly number[]) => {
    if (members.every((m) => (listed.get(m) ?? []).some((l) => model.nodes[l].type === 'library')))
      return 'categories'
    const types = new Set(members.map((m) => model.nodes[m].type))
    return types.size === 1 ? NOUNS[[...types][0]] : undefined
  }
  const t = areaTree(model, clusters, tree, key, input.reveal)
  const holds = (p: number) => (t.childrenOf.get(p)?.length ?? 0) > 0
  const forced = [...(input.extra ?? [])].filter((p) => t.containerOf.has(p))
  // whether a part drawn whatever sits at or under these parts: then the way to it opens
  const leadsTo = (parts: readonly number[]) =>
    forced.length > 0 &&
    parts.some((p) => forced.includes(p) || descendantsOf(t, p).some((d) => forced.includes(d)))
  const place = (children: readonly number[], under: string, owner: string) => {
    for (const entry of foldEntries(model, children, weight, owner, VIEW_CAP, holds, noun)) {
      if ('fold' in entry) {
        const { fold } = entry
        const open = (input.foldsOpen?.has(fold.id) ?? false) || leadsTo(fold.members)
        const f = node(
          fold.id,
          'part',
          -1,
          key,
          domain.key,
          fold.label,
          kindOf(fold.type).key,
          domain.tone,
          fold.members.length,
          !open,
          CLUSTER_RADIUS,
        )
        f.type = fold.type
        f.opens = true
        f.members = fold.members
        f.covers = open ? [] : fold.members.flatMap((m) => [m, ...descendantsOf(t, m)])
        hang(f, under)
        if (open) place(fold.members, f.id, f.id)
        continue
      }
      const part = entry.part
      const p = partNode(model, clusters, part, key, label, domain)
      p.label = shortName(p.label, label)
      const inside = descendantsOf(t, part)
      const open =
        inside.length > 0 &&
        ((input.partsOpen?.has(part) ?? false) || leadsTo(t.childrenOf.get(part) ?? []))
      const lists = model.nodes[part].type === 'group' ? (listed.get(part)?.length ?? 0) : 0
      if (inside.length > 0) {
        p.opens = true
        p.collapsed = !open
        p.size = inside.length
      } else if (lists > 0) {
        // a library category: its libraries are listed in its details, never drawn
        p.collapsed = true
        p.size = lists
      }
      p.covers = [part, ...(open ? [] : inside)]
      hang(p, under)
      placed.push(part)
      if (open) place(t.childrenOf.get(part) ?? [], p.id, p.id)
    }
  }
  place(t.childrenOf.get(-1) ?? [], parent, parent)
  return placed
}

/** MOCKUP (#1708): a port of an open area, drawn while To build is on; its rim dashed while it is still to build. */
export function portNode(...args: Parameters<typeof partNode>): ViewNode {
  const p = partNode(...args)
  p.planned = !args[0].nodes[args[2]].facts.some(
    (f) => f.label === 'Status' && f.value !== 'To build',
  )
  return p
}
