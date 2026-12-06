import type { Level, ViewNode } from './view'

/**
 * How a node is drawn, to the agreed spec: its shape and size, its glow, rings, badges and marks. Pure numbers and
 * formulas; `paint2d.ts` only applies them.
 */

export type Shape = 'circle' | 'table' | 'rule' | 'hexagon' | 'octagon' | 'diamond' | 'triangle'

/** The shape of a part by its kind; a check is a triangle whatever its kind. Everything else is a circle. */
const KIND_SHAPE: Record<string, Shape> = {
  data: 'table',
  api: 'hexagon',
  library: 'octagon',
  agent: 'diamond',
  rule: 'rule',
}
const CHECKS = new Set(['check', 'ci-workflow'])

export function shapeOf(node: Pick<ViewNode, 'level' | 'kind' | 'type'>): Shape {
  if (node.level !== 'part') return 'circle'
  if (node.type && CHECKS.has(node.type)) return 'triangle'
  return KIND_SHAPE[node.kind] ?? 'circle'
}

/** A rounded square: its half-size as a share of the radius, and its corner as a share of the half-size. */
export const SQUARES = {
  table: { half: 0.95, corner: 0.3 },
  rule: { half: 0.95, corner: 0.15 },
}

/** A regular polygon: its sides, its reach as a share of the radius and its turn in radians. */
export const POLYGONS = {
  hexagon: { sides: 6, reach: 1.1, turn: Math.PI / 6 },
  octagon: { sides: 8, reach: 1.08, turn: Math.PI / 8 },
  diamond: { sides: 4, reach: 1.3, turn: 0 },
  triangle: { sides: 3, reach: 1.35, turn: -Math.PI / 2 },
}

/** The corners of a polygon shape of radius `r` centred on (`x`, `y`). */
export function polygonPoints(shape: keyof typeof POLYGONS, x: number, y: number, r: number) {
  const { sides, reach, turn } = POLYGONS[shape]
  return Array.from({ length: sides }, (_, i) => {
    const angle = turn + (i * 2 * Math.PI) / sides
    return { x: x + Math.cos(angle) * r * reach, y: y + Math.sin(angle) * r * reach }
  })
}

/** A workflow step: its number's size and weight, and the ring round one that needs the reader. */
export function stepMarker(r: number, needsInput: boolean) {
  return {
    size: r * 0.95,
    weight: 700,
    ring: needsInput ? { width: 2, radius: r + 2.5 } : null,
  }
}

/** The glow round the centre, the domains, the selected part and the parts of a traced path. */
export const GLOW = { from: 0.6, centre: 3.2, other: 2.5 }

export const glowReach = (level: Level, r: number, pulse: number) =>
  r * (level === 'root' ? GLOW.centre : GLOW.other) * pulse

/** The glow breathes by its radius; it stands still without motion. */
export const glowPulse = (now: number, x: number, animate: boolean) =>
  animate ? 1 + Math.sin(now / 900 + x * 0.01) * 0.08 : 1

/** The glow's strength at its middle. The map's own green is softer than any other colour (the owner's call). */
export const glowAlpha = ({ selected, green }: { selected: boolean; green: boolean }) =>
  green ? (selected ? 0.3 : 0.16) : selected ? 0.45 : 0.28

/** A domain and an area: a fill and a stroke in their own colour, the stroke dashed while closed, a dot at the middle. */
export const HUB = {
  module: { fill: 0.24, stroke: 3 },
  cluster: { fill: 0.16, stroke: 2.2 },
  dash: [4, 3],
  dot: 0.38,
  centreStroke: { width: 2, alpha: 0.7 },
}

/** The rim of a note. */
export const NOTE_STROKE = { width: 1.5, alpha: 0.6 }

/** The count badge on a closed group. */
export const BADGE = { stroke: 1.2, weight: 600, text: 1.05 }
export const badgeCentre = (x: number, y: number, r: number) => ({
  x: x + 0.78 * r,
  y: y - 0.78 * r,
})
export const badgeRadius = (k: number) => Math.max(6.5, 8 / Math.sqrt(k))
export const badgeText = (count: number) => String(Math.min(99, count))

/**
 * The layer badges, at one size on screen whatever the zoom (11 px numbers): the violations to remove
 * above a node's left (a cross, a solid rim) and the ports to build below it (a plus, a dashed rim). The eight groups
 * always carry them; an area once zoomed in enough for them to fit, a part and the ports badge only closer still.
 */
export type LayerBadge = {
  kind: 'removes' | 'builds'
  x: number
  y: number
  w: number
  h: number
  text: string
}
/** The room kept between a node's ring (with its dashed selection ring) and its layer badges, in screen pixels. */
const RING_CLEAR_PX = 8
export const LAYER_BADGE = { radiusPx: 10, areaZoom: 0.6, closeZoom: 1.2, text: 1.1 }
export function layerBadges(
  node: Pick<ViewNode, 'x' | 'y' | 'radius' | 'removes' | 'builds' | 'level' | 'id'>,
  k: number,
  corner = CORNER.get(node.id) ?? 0,
) {
  if (CULLED.has(node.id)) return []
  const close = k >= LAYER_BADGE.closeZoom
  // A part's violations show as soon as an area's do, so an opened area reads at the zoom it is framed at
  const shown = node.level === 'module' || k >= LAYER_BADGE.areaZoom
  if (!shown) return []
  const br = LAYER_BADGE.radiusPx / k
  const [x, y, r] = [node.x ?? 0, node.y ?? 0, node.radius]
  // the corner the pill takes: upper left first, then lower left, lower right, upper right (`placeLayerBadges`)
  const [sx, sy] = CORNERS[corner]
  const pill = (kind: LayerBadge['kind'], count: number, dy: number): LayerBadge => {
    const text = String(count)
    const w = br * (2.2 + 0.66 * text.length)
    // the pill's inner corner sits just outside the node's ring, never on it
    const reach = (r + RING_CLEAR_PX / k) * Math.SQRT1_2
    const inner = { x: x + sx * reach, y: y + dy * reach }
    return {
      kind,
      x: sx < 0 ? inner.x - w : inner.x,
      y: dy < 0 ? inner.y - br * 2 : inner.y,
      w,
      h: br * 2,
      text,
    }
  }
  return [
    ...(node.removes ? [pill('removes', node.removes, sy)] : []),
    ...(node.builds && close ? [pill('builds', node.builds, -sy)] : []),
  ]
}
/** The corners a layer badge may take, as (x, y) signs, in the order they are tried. */
const CORNERS = [
  [-1, -1],
  [-1, 1],
  [1, 1],
  [1, -1],
] as const
/** The nodes whose layer badges would cover another's at this zoom (`placeLayerBadges`): drawn without them. */
const CULLED = new Set<string>()
/** The corner each node's layer badges took (`placeLayerBadges`). */
const CORNER = new Map<string, number>()

/**
 * Places the layer badges, the larger counts first: each takes the corner of its node farthest from the other nodes
 * among those where it covers no other node and no badge already kept; with none free it is left out until there is room, so no number is ever
 * drawn over another or under a node. The names are placed after, keeping clear of every badge kept.
 */
export function cullLayerBadges(
  nodes: readonly ViewNode[],
  k: number,
  /** The marks on the lines to remove: a corner clear of them is taken first */
  marks: readonly { x: number; y: number; r: number }[] = [],
) {
  CULLED.clear()
  CORNER.clear()
  const kept: LayerBadge[] = []
  const overlaps = (a: LayerBadge, b: LayerBadge) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  const onNode = (b: LayerBadge, own: ViewNode) =>
    nodes.some((n) => {
      if (n === own) return false
      const [nx, ny] = [n.x ?? 0, n.y ?? 0]
      const cx = Math.max(b.x, Math.min(nx, b.x + b.w))
      const cy = Math.max(b.y, Math.min(ny, b.y + b.h))
      return Math.hypot(nx - cx, ny - cy) < n.radius
    })
  const onMark = (b: LayerBadge) =>
    marks.some((m) => {
      const cx = Math.max(b.x, Math.min(m.x, b.x + b.w))
      const cy = Math.max(b.y, Math.min(m.y, b.y + b.h))
      return Math.hypot(m.x - cx, m.y - cy) < m.r
    })
  const order = nodes
    .filter((n) => n.removes || n.builds)
    .sort((a, b) => (b.removes ?? 0) - (a.removes ?? 0))
  for (const node of order) {
    // of the free corners, the one farthest from every other node, so the badge reads as its own node's
    const room = (b: LayerBadge) =>
      Math.min(
        ...nodes
          .filter((n) => n !== node)
          .map((n) => Math.hypot((n.x ?? 0) - (b.x + b.w / 2), (n.y ?? 0) - (b.y + b.h / 2))),
      )
    const open = CORNERS.map((_, i) => i).filter((i) =>
      layerBadges(node, k, i).every((b) => !kept.some((o) => overlaps(b, o)) && !onNode(b, node)),
    )
    // a corner that hides no line's mark comes first; with none, the badge still shows
    const clear = open.filter((i) => layerBadges(node, k, i).every((b) => !onMark(b)))
    const free = clear.length > 0 ? clear : open
    const corner =
      free.length === 0
        ? -1
        : free.reduce((best, i) =>
            Math.min(...layerBadges(node, k, i).map(room)) >
            Math.min(...layerBadges(node, k, best).map(room))
              ? i
              : best,
          )
    if (corner < 0) CULLED.add(node.id)
    else {
      CORNER.set(node.id, corner)
      kept.push(...layerBadges(node, k, corner))
    }
  }
}

/** A pill as the disc the name placing keeps clear of. */
export const badgeDisc = (b: LayerBadge) => ({
  x: b.x + b.w / 2,
  y: b.y + b.h / 2,
  // a little past the pill's ends, so a name never touches it
  r: b.w / 2 + b.h * 0.25,
})

/** The dot on a part with watch-outs, shown once the map is zoomed in. */
export const watchDot = (r: number, k: number) =>
  k > 0.7 ? { dx: 0.75 * r, dy: -0.75 * r, radius: Math.max(2.2, 0.32 * r) } : null

/** The dot under a pinned node. */
export const PIN = { radius: 2, gap: 3.5 }

/** The ring round the selected or hovered part: its width is divided by sqrt(k); a hovered part's is fainter. */
export const RING = { width: 1.6, dash: [5, 4], gap: 6, hover: 0.6 }
export const ringDashOffset = (now: number, animate: boolean) => (animate ? -now / 35 : 0)

/** Tables and endpoints are drawn first, then parts, areas, domains and the centre. */
export const drawRank = (node: Pick<ViewNode, 'level' | 'kind'>) =>
  node.level === 'root'
    ? 4
    : node.level === 'module'
      ? 3
      : node.level === 'cluster'
        ? 2
        : node.kind === 'data' || node.kind === 'api'
          ? 0
          : 1
