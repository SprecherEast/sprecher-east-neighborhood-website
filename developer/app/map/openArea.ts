import type { Clusters } from './clusters'
import { areaTree, descendantsOf, foldEntries, listedBy, VIEW_CAP } from './disclosure'
import type { Domain, Hierarchy } from './domains'
import { FOUNDATION_ID, FOUNDATION_LABEL, foundationOf } from './foundation'
import { kindOf } from './kinds'
import type { MapModel } from './model'
import type { ViewInput, ViewNode } from './view'
import { CLUSTER_RADIUS, node, partNode } from './viewNode'

/** The area being opened: its key and name, its domain, and the node its parts hang from. */
type Opened = { key: string; label: string; domain: Domain; parent: string }

/** The words for a folded set where its type's own word is not the reader's: pages, library categories. */
export const NOUNS: Record<string, string> = { screen: 'pages' }

/** A part's name inside its own open area: without the area's name before it ("Application layer", not "Accounts: Application layer"). */
export const shortName = (name: string, area: string) =>
  name.startsWith(`${area}: `) ? name.slice(area.length + 2) : name

/**
 * What an open area draws (the owner's decision of 2026-12-06 on #1753), one level of its tree at a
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
  input: Pick<ViewInput, 'reveal' | 'partsOpen' | 'foldsOpen' | 'extra' | 'layersOn'>,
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
  const place = (children: readonly number[], under: string, owner: string, cap = VIEW_CAP) => {
    for (const entry of foldEntries(model, children, weight, owner, cap, holds, noun)) {
      if ('fold' in entry) {
        const { fold } = entry
        const asked = input.foldsOpen?.has(fold.id) ?? false
        const open = asked || leadsTo(fold.members)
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
        // opened on the way to a selection: kept open once shown, so it does not close as the selection moves
        if (open && !asked) f.opensFor = true
        hang(f, under)
        if (open) place(fold.members, f.id, f.id)
        continue
      }
      const part = entry.part
      const p = partNode(model, clusters, part, key, label, domain)
      p.label = shortName(p.label, label)
      const inside = descendantsOf(t, part)
      const asked = input.partsOpen?.has(part) ?? false
      const open = inside.length > 0 && (asked || leadsTo(t.childrenOf.get(part) ?? []))
      if (open && !asked) p.opensFor = true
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
  // the libraries used across most of the system are one node, first, within the dozen (`foundation.ts`)
  const foundation = foundationOf(model)
  const base = foundation.area === key && foundation.members.length > 0
  if (base) {
    const f = node(
      FOUNDATION_ID,
      'part',
      -1,
      key,
      domain.key,
      FOUNDATION_LABEL,
      kindOf('library').key,
      domain.tone,
      foundation.members.length,
      true,
      CLUSTER_RADIUS,
    )
    f.type = 'group'
    f.covers = foundation.members
    hang(f, parent)
  }
  // the area's ports, drawn beside its parts while To build is on, count within its dozen too
  const ports = input.layersOn.has('to-build') ? (clusters.ports.get(key)?.length ?? 0) : 0
  place(t.childrenOf.get(-1) ?? [], parent, parent, VIEW_CAP - (base ? 1 : 0) - ports)
  return placed
}

/** A port of an open area, drawn while To build is on; its rim dashed while it is still to build. */
export function portNode(...args: Parameters<typeof partNode>): ViewNode {
  const p = partNode(...args)
  p.planned = !args[0].nodes[args[2]].facts.some(
    (f) => f.label === 'Status' && f.value !== 'To build',
  )
  return p
}
