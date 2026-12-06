import type { Clusters } from './clusters'
import { areaTree, descendantsOf, foldEntries, listedBy, VIEW_CAP } from './disclosure'
import type { Domain, Hierarchy } from './domains'
import { kindOf } from './kinds'
import type { MapModel } from './model'
import type { ViewInput, ViewNode } from './view'
import { CLUSTER_RADIUS, node, partNode } from './viewNode'

/** The area being opened: its key and name, its domain, and the node its parts hang from. */
type Opened = { key: string; label: string; domain: Domain; parent: string }

/**
 * MOCKUP (#1708, the owner's decision of 2026-12-06 on #1753): what an open area draws, one level of its tree at a
 * time: at most `VIEW_CAP` nodes for each opened node, the rest folded into named groups; a part with parts inside it
 * shows their count and opens one level more; a library category shows its libraries' count and lists them. Each
 * node is handed to `hang` with the node it hangs from; returns the parts drawn.
 */
export function placeOpenArea(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  { key, label, domain, parent }: Opened,
  input: Pick<ViewInput, 'reveal' | 'partsOpen'>,
  hang: (n: ViewNode, under: string) => void,
): number[] {
  const placed: number[] = []
  const listed = listedBy(model)
  // how connected a part is, its listed parts (a category's libraries) included: the most connected stay drawn
  const weight = (part: number) =>
    model.incident[part].length +
    (listed.get(part) ?? []).reduce((sum, p) => sum + model.incident[p].length, 0)
  // a set of library categories is called that, not a set of folders
  const noun = (members: readonly number[]) =>
    members.every((m) => (listed.get(m) ?? []).some((l) => model.nodes[l].type === 'library'))
      ? 'categories'
      : undefined
  const t = areaTree(model, clusters, tree, key, input.reveal)
  const holds = (p: number) => (t.childrenOf.get(p)?.length ?? 0) > 0
  const place = (container: number, under: string, owner: string) => {
    const children = t.childrenOf.get(container) ?? []
    for (const entry of foldEntries(model, children, weight, owner, VIEW_CAP, holds, noun)) {
      if ('fold' in entry) {
        const { fold } = entry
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
          true,
          CLUSTER_RADIUS,
        )
        f.type = fold.type
        f.members = fold.members
        f.covers = fold.members.flatMap((m) => [m, ...descendantsOf(t, m)])
        hang(f, under)
        continue
      }
      const part = entry.part
      const p = partNode(model, clusters, part, key, label, domain)
      const inside = descendantsOf(t, part)
      const open = inside.length > 0 && (input.partsOpen?.has(part) ?? false)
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
      if (open) place(part, p.id, p.id)
    }
  }
  place(-1, parent, parent)
  return placed
}
