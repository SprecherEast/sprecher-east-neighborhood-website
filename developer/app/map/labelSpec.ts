import type { ViewNode } from './view'

/**
 * Where and how names are drawn, to the agreed spec: their size and weight, the text, when each is shown, in what
 * order, and the overlap rule. Pure numbers and formulas; `labels2d.ts` only applies them. Names are never rotated.
 */

type Named = Pick<ViewNode, 'level' | 'kind'>

/** A note is a part of kind doc; a table or an endpoint a part of kind data or api. */
const isNote = (n: Named) => n.level === 'part' && n.kind === 'doc'
const isThing = (n: Named) => n.level === 'part' && (n.kind === 'data' || n.kind === 'api')

/** The size of a name on screen before the zoom is applied, in CSS pixels. */
export const labelBasePx = (n: Named) =>
  n.level === 'root'
    ? 17
    : n.level === 'module'
      ? 15
      : n.level === 'cluster'
        ? 12.5
        : isThing(n)
          ? 10.5
          : 11.5

/** How much the zoom changes a name: its square root, kept between 0.85 and 1.25. */
export const labelZoom = (k: number) => Math.min(1.25, Math.max(0.85, Math.sqrt(k)))

/** The size of a name in world units. */
export const labelSizeWorld = (n: Named, k: number) => (labelBasePx(n) * labelZoom(k)) / k

export const labelWeight = (n: Named) =>
  n.level === 'root' || n.level === 'module' ? 700 : n.level === 'cluster' ? 600 : 500

/** A name longer than `over` characters is cut to `keep` and an ellipsis, unless it is the selected or hovered part's. */
export const CUT_AT = { over: 38, keep: 36 }
export const labelText = (label: string, whole: boolean) =>
  !whole && label.length > CUT_AT.over ? `${label.slice(0, CUT_AT.keep)}…` : label

/** A domain's name longer than this many characters may be stacked on two lines where one line has no room; the centre's at any length. */
export const STACK_OVER = 16

/**
 * The two lines a long name of a domain, or the centre's name, is stacked on (a map's usual answer to a long name in
 * a tight place; the centre's stays level, so stacking is its one way to narrow): broken at the space that leaves the
 * two lines most even. `key` stacks a long name of another node the same way (a child of the open group, which must
 * show like a group's). Null for a short name, one with no space, or any other node's.
 */
export function stackedLines(
  n: Named,
  label: string,
  key = false,
  /** Only a name longer than this stacks */
  over = STACK_OVER,
): [string, string] | null {
  if (n.level !== 'root' && ((n.level !== 'module' && !key) || label.length <= over)) return null
  let best = -1
  for (let i = label.indexOf(' '); i >= 0; i = label.indexOf(' ', i + 1))
    if (best < 0 || Math.abs(label.length - 2 * i) < Math.abs(label.length - 2 * best)) best = i
  return best < 0 ? null : [label.slice(0, best), label.slice(best + 1)]
}

export type Standing = { selected: boolean; hovered: boolean; inFocus: boolean }

/** Whether a name is shown at zoom `k`. */
export function labelShown(n: Named, k: number, { selected, hovered, inFocus }: Standing): boolean {
  if (selected || hovered) return true
  if (n.level === 'root' || n.level === 'module') return true
  if (k > 1.5) return true
  if (inFocus && k > 0.35) return true
  if (n.level === 'cluster' || isNote(n)) return k > 0.3
  return !isThing(n) && k > 0.85
}

/** How early a name is placed: the centre first, then domains, areas, notes, parts, tables and endpoints. */
export const labelRank = (n: Named) =>
  n.level === 'root'
    ? 0
    : n.level === 'module'
      ? 1
      : n.level === 'cluster'
        ? 2
        : isNote(n)
          ? 3
          : isThing(n)
            ? 5
            : 4

export type OrderInput = {
  selected: string | null
  hovered: string | null
  /** The nodes in focus; null when nothing is */
  focus: ReadonlySet<string> | null
  /** How many lines touch a node */
  degree: (id: string) => number
}

/**
 * Where the centre's name comes in the order: after the domains', which are what a reader opens the map to find
 * (the centre is named in the panel's title too), and before every area's.
 */
const CENTRE_AFTER_DOMAINS = 0.99

/**
 * The nodes in the order their names are placed: the selected or hovered, then focus, then by rank and how busy;
 * the domains among themselves by the length of their names, the longest (the hardest to place) first, and the
 * centre after them.
 */
export function labelOrder<T extends ViewNode>(nodes: readonly T[], input: OrderInput): T[] {
  const weight = (n: T) =>
    n.id === input.selected || n.id === input.hovered
      ? -Infinity
      : input.focus?.has(n.id)
        ? -2
        : n.level === 'root'
          ? CENTRE_AFTER_DOMAINS
          : n.level === 'module'
            ? labelRank(n) - Math.min(0.9, n.label.length / 40)
            : labelRank(n) - Math.min(0.9, input.degree(n.id) / 40)
  return [...nodes].sort((a, b) => weight(a) - weight(b))
}

/**
 * The plate under the name of an open group or area, which sits in the fan of lines it opened: a rounded box in the
 * page's background, `pad` CSS pixels round the text, so the name reads over its own lines.
 */
export const PLATE = { alpha: 0.85, pad: { x: 5, y: 2 }, radius: 6 }

/**
 * Whether a name stands on a plate: the centre's, a group's or an area's while it is open, and a folder's inside an
 * open area (the part that heads a branch, with its own lines round it).
 */
export const onPlate = (n: Pick<ViewNode, 'level' | 'collapsed' | 'hub'>) =>
  n.level === 'part' ? n.hub === true : !n.collapsed

/** The leader line from a node to a name set away from it: `width / k` wide, in the name's colour at `alpha`. */
export const LEADER = { width: 0.75, alpha: 0.35 }

/** The halo under a name, in the page's background: a round stroke `width / k` wide. */
export const HALO = { width: 3.5, alpha: 0.9 }

/** A name's opacity: the node's own strength; hidden while the node has barely appeared. */
export const labelOpacity = (dim: number, ap: number) => (ap < 0.3 ? 0 : dim * Math.min(1, ap))
