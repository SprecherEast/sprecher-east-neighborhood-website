import type { Box } from './labelPlan'
import type { ViewNode } from './view'

/** Each node's parent in the drill-down as drawn: a domain's is the root, an area's its domain, a part's its area. */
export function parents(nodes: readonly ViewNode[]) {
  const root = nodes.find((n) => n.level === 'root')
  const domains = new Map(nodes.filter((n) => n.level === 'module').map((n) => [n.module, n]))
  const areas = new Map(nodes.filter((n) => n.level === 'cluster').map((n) => [n.cluster, n]))
  return (node: ViewNode): ViewNode | undefined =>
    node.level === 'module'
      ? root
      : node.level === 'cluster'
        ? domains.get(node.module)
        : node.level === 'part'
          ? areas.get(node.cluster)
          : undefined
}

/** The angle pointing from `parent` through `node`, or none for the root or a node on top of its parent. */
export function awayFrom(node: ViewNode, parent: ViewNode | undefined): number | undefined {
  if (!parent || parent.x === undefined || node.x === undefined) return undefined
  const dx = node.x - parent.x
  const dy = (node.y ?? 0) - (parent.y ?? 0)
  return Math.hypot(dx, dy) < 1 ? undefined : Math.atan2(dy, dx)
}

/**
 * Where a name runs along its node's spoke from the root (at the middle): from just outside the node, `gap` off,
 * outward; on the left half turned the other way up and aligned to its end, so it never reads upside down.
 */
export function radialLabel(
  node: { x?: number; y?: number; radius: number },
  gap: number,
): { x: number; y: number; angle: number; align: 'left' | 'right' } {
  const x = node.x ?? 0
  const y = node.y ?? 0
  const t = Math.atan2(y, x)
  const d = node.radius + gap
  const left = Math.cos(t) < -1e-9
  return {
    x: x + Math.cos(t) * d,
    y: y + Math.sin(t) * d,
    angle: left ? t - Math.PI * Math.sign(t || 1) : t,
    align: left ? 'right' : 'left',
  }
}

/** A name to run along its node's spoke: its text, font, importance and size in graph units. */
export type Spoke = {
  node: ViewNode
  text: string
  font: string
  priority: number
  w: number
  h: number
}

const inside = (b: Box, x: number, y: number) =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h

/**
 * The spoke names that fit, the most important first: each must start and end inside `bounds`, cross no name
 * already placed (`taken`), and keep a name's height from every name already set along a nearby spoke whose span it
 * shares; the rest give way until the reader zooms in.
 */
export function fitSpokes(
  spokes: readonly Spoke[],
  bounds: Box,
  k: number,
  taken: readonly Box[] = [],
) {
  const kept: (Spoke & {
    at: ReturnType<typeof radialLabel>
    t: number
    from: number
    to: number
  })[] = []
  for (const spoke of [...spokes].sort((a, b) => b.priority - a.priority)) {
    // clear of a collapsed area's count badge, at its upper right
    const at = radialLabel(spoke.node, (spoke.node.collapsed ? 16 : 4) / k)
    const t = Math.atan2(spoke.node.y ?? 0, spoke.node.x ?? 0)
    const from = Math.hypot(at.x, at.y)
    const to = from + spoke.w
    if (!inside(bounds, at.x, at.y) || !inside(bounds, Math.cos(t) * to, Math.sin(t) * to)) continue
    // nor across a name already placed
    const along = spokeBoxes([{ ...spoke, t, from, to }])
    if (along.some((a) => taken.some((b) => overlaps(a, b)))) continue
    const crowds = kept.some((o) => {
      const apart =
        Math.abs(Math.atan2(Math.sin(t - o.t), Math.cos(t - o.t))) * Math.min(from, o.from)
      return apart < (spoke.h + o.h) / 2 && from < o.to && o.from < to
    })
    if (!crowds) kept.push({ ...spoke, at, t, from, to })
  }
  return kept
}

/**
 * Whether a node's name runs along its spoke from the root rather than beside it: in the mind map every area's and
 * part's; in the organic layout an area's once two domains or more are open (Expand all), or on a narrow screen
 * (`narrow`), where the areas stand close on their ring and upright names would meet or cross the lines.
 */
export function spokeNamed(
  node: ViewNode,
  all: readonly ViewNode[],
  mind: boolean,
  narrow = false,
): boolean {
  if (node.level === 'part') return mind
  if (node.level !== 'cluster') return false
  return mind || narrow || all.filter((n) => n.level === 'module' && !n.collapsed).length >= 2
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** The squares, a name's height wide, that the spoke names `kept` cover along their spokes, for later names to avoid. */
export function spokeBoxes(
  kept: readonly { t: number; from: number; to: number; h: number }[],
): Box[] {
  const out: Box[] = []
  for (const { t, from, to, h } of kept)
    for (let d = from + h / 2; d < to + h / 2; d += h)
      out.push({ x: Math.cos(t) * d - h / 2, y: Math.sin(t) * d - h / 2, w: h, h })
  return out
}

/** A straight line drawn on the map, from (`x1`, `y1`) to (`x2`, `y2`), in graph units. */
export type Segment = { x1: number; y1: number; x2: number; y2: number }

/** Whether the line `s` runs through the box `b` (clipped against its sides, Liang–Barsky). */
function crosses(s: Segment, b: Box): boolean {
  const dx = s.x2 - s.x1
  const dy = s.y2 - s.y1
  let lo = 0
  let hi = 1
  const edges: [number, number][] = [
    [-dx, s.x1 - b.x],
    [dx, b.x + b.w - s.x1],
    [-dy, s.y1 - b.y],
    [dy, b.y + b.h - s.y1],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const t = q / p
    if (p < 0) lo = Math.max(lo, t)
    else hi = Math.min(hi, t)
    if (lo > hi) return false
  }
  return true
}

/**
 * The places of `spots` no line in `lines` runs through, in their order: the root's name stays off the drill-down
 * lines to its domains. Where every place is crossed, all are kept, since the root is always named.
 */
export function clearOfLines<T extends Box>(spots: readonly T[], lines: readonly Segment[]): T[] {
  const clear = spots.filter((spot) => !lines.some((line) => crosses(line, spot)))
  return clear.length > 0 ? clear : [...spots]
}

/** The lines from the root to each domain drawn around it. */
export function rootSegments(nodes: readonly ViewNode[]): Segment[] {
  const root = nodes.find((n) => n.level === 'root')
  if (root?.x === undefined || root.y === undefined) return []
  return nodes
    .filter((n) => n.level === 'module' && n.x !== undefined && n.y !== undefined)
    .map((n) => ({ x1: root.x ?? 0, y1: root.y ?? 0, x2: n.x ?? 0, y2: n.y ?? 0 }))
}

/**
 * Whether upright names, each centred under its node (`w` wide, `h` tall, below a node of radius `r`), would meet:
 * on a narrow drawing the areas' names then run along their spokes instead; while they all fit, they stay level.
 */
export function uprightMeet(
  names: readonly { x: number; y: number; r: number; w: number; h: number }[],
): boolean {
  const boxes = names.map((n) => ({ x: n.x - n.w / 2, y: n.y + n.r, w: n.w, h: n.h }))
  return boxes.some((a, i) => boxes.slice(i + 1).some((b) => overlaps(a, b)))
}
