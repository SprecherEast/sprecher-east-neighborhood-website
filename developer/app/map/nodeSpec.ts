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
 * MOCKUP (#1708): the layer badges of an area or a domain: the breaks to remove at its upper left (a cross, a solid
 * rim) and the ports to build at its lower left (a plus, a dashed rim), each a pill as tall as the count badge,
 * ending short of the count badge, which keeps the upper right.
 */
export type LayerBadge = {
  kind: 'removes' | 'builds'
  x: number
  y: number
  w: number
  h: number
  text: string
}
export function layerBadges(
  node: Pick<ViewNode, 'x' | 'y' | 'radius' | 'removes' | 'builds'>,
  k: number,
) {
  const br = badgeRadius(k)
  const [x, y, r] = [node.x ?? 0, node.y ?? 0, node.radius]
  const pill = (kind: LayerBadge['kind'], count: number, dy: number): LayerBadge => {
    const text = String(count)
    const w = br * (2.1 + 0.62 * text.length)
    // its right end a gap short of the count disc's left edge, so the two never touch on a small area
    const right = x + 0.78 * r - br * 1.3
    return { kind, x: right - w, y: y + dy * 0.78 * r - br, w, h: br * 2, text }
  }
  return [
    ...(node.removes ? [pill('removes', node.removes, -1)] : []),
    ...(node.builds ? [pill('builds', node.builds, 1)] : []),
  ]
}
/** A pill as the disc the name placing keeps clear of. */
export const badgeDisc = (b: LayerBadge) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, r: b.w / 2 })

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
