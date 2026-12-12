import { layerType } from './layerTypes'
import type { ViewLink, ViewNode } from './view'

/**
 * The numbers the map is built to, from the agreed spec: sizes, charges, the physics of one tick, the radial
 * layout's rings. Each one is pinned by a test (`spec.test.ts`).
 */

/** The layout's shape: organic (domains on an ellipse, the rest free) or a mind map (every level on a ring). */
export type Layout = 'organic' | 'mind'

/** Ticks run before the first draw, and the alpha the layout then continues from. */
export const OPENING_TICKS = 260
export const OPENING_ALPHA = 0.25
/** Alpha shrinks by this factor every tick; no tick runs below `ALPHA_MIN`. */
export const ALPHA_KEEP = 0.988
export const ALPHA_MIN = 0.004
/** A tick keeps this share of a part's speed, and never lets it exceed `SPEED_CAP` after that. */
export const VELOCITY_KEEP = 0.58
export const SPEED_CAP = 60
/** The least alpha while a part is dragged, after a drop or a pin, when a group opens, and on Expand all. */
export const DRAG_ALPHA = 0.3
export const DROP_ALPHA = 0.25
export const OPEN_ALPHA = 0.7
export const EXPAND_ALPHA = 1

/** Pairs further apart than this do not push each other (compared as a square). */
export const REACH = 1300
export const COLLIDE_PUSH = 0.3
export const COLLIDE_AIR_GROUP = 60
export const COLLIDE_AIR = 10

/** The domains' anchor ellipse (half width and half height) and how hard it, the centre and the rest pull. */
export const ANCHOR = { x: 380, y: 300 } as const
export const ANCHOR_PULL = 0.03
export const CENTRE_PULL = 0.1
export const GRAVITY = 0.0012

/** How far from its anchor's direction, at most, a domain first appears (`spawn.ts`). */
export const DOMAIN_SPAWN = 120

/** The domains the centre's reach and the ellipse were drawn for: with more, both grow so each keeps its room. */
export const ANCHOR_DOMAINS = 4
export const roomFor = (domains: number) => Math.max(1, domains / ANCHOR_DOMAINS)

/** Where domain `i` of `n` is anchored: evenly round the ellipse, the first at the top. */
export function anchorOf(i: number, n: number): { x: number; y: number; angle: number } {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, n)
  // the ellipse's length grows with the domains, so its half axes do too, never below the agreed size
  const grow = roomFor(n)
  return { x: Math.cos(angle) * ANCHOR.x * grow, y: Math.sin(angle) * ANCHOR.y * grow, angle }
}

/** Whether a kind of part is a table or an endpoint (small, free in the mind map). */
export const isDataKind = (kind: string) => kind === 'data' || kind === 'api'

/** The charge (`q`) of a node: how hard it pushes others away. */
export function chargeOf(node: Pick<ViewNode, 'level' | 'kind'>): number {
  if (node.level === 'root') return 2600
  if (node.level === 'module') return 2200
  if (node.level === 'cluster') return 1500
  return isDataKind(node.kind) ? 190 : 330
}

/** A node that holds others, so two of them keep more air between them. */
export const hasChildren = (node: Pick<ViewNode, 'level'>) => node.level !== 'part'

/** The kind of a line, from its layer, for its length and strength. */
export type LinkType = 'data' | 'flow' | 'uses' | 'applies' | 'other'
const KNOWN: ReadonlySet<string> = new Set<LinkType>(['data', 'flow', 'uses', 'applies', 'other'])
/** A layer's line type (`layerTypes.ts`, the one mapping), the types that have no length or strength here being "other". */
export const linkType = (layer: string): LinkType => {
  const type = layerType(layer)
  return KNOWN.has(type) ? (type as LinkType) : 'other'
}

const LENGTH: Record<LinkType, number> = {
  data: 70,
  flow: 150,
  uses: 120,
  applies: 260,
  other: 180,
}
const BASE: Record<LinkType, number> = {
  data: 0.12,
  flow: 0.045,
  uses: 0.03,
  applies: 0.006,
  other: 0.03,
}

type End = ViewLink['source']
const node = (end: End) => (typeof end === 'string' ? undefined : end)

/** How long a line rests, in graph units. */
export function restingLength(link: ViewLink): number {
  if (link.tree) {
    const [from, to] = [node(link.source), node(link.target)]
    if (from?.level === 'root') return 250 * roomFor(from.size)
    if (from?.level === 'module' && to) return 190 + Math.sqrt(to.size) * 9
    return 58 + Math.sqrt(from?.size ?? 0) * 7
  }
  return LENGTH[linkType(link.layer)]
}

/** How hard a line pulls, as a share of its stretch. */
export function linkStrength(link: ViewLink, layout: Layout = 'organic'): number {
  const type = linkType(link.layer)
  if (layout === 'mind' && (link.tree || type !== 'data')) return 0
  if (link.tree) return 0.55
  const [a, b] = [node(link.source), node(link.target)]
  const group = (a && hasChildren(a)) || (b && hasChildren(b)) ? 0.22 : 1
  const strength = BASE[type] * group * Math.min(3, 1 + Math.log2(Math.max(1, link.count)))
  return layout === 'mind' ? 0.25 * strength : strength
}

/** The share of a line's move its child end takes: the drill-down's lines mostly move the child. */
export const childShare = (link: ViewLink) => (link.tree ? 0.85 : 0.5)

/** Radial (mind map) layout: the rings by depth, from the leaves' count. */
export function ringsOf(totalLeaves: number): number[] {
  const r3 = Math.max(780, (totalLeaves * 30) / (2 * Math.PI))
  return [0, Math.max(240, r3 * 0.3), Math.max(500, r3 * 0.64), r3, r3 + 200]
}
/** The radial layout pulls each node to its ring place by this much, plus this much of alpha. */
export const RADIAL_PULL = { base: 0.06, alpha: 0.1 } as const
/** Repulsion is scaled by this in the radial layout. */
export const RADIAL_REPULSION = 0.3
/** The angle range the radial layout fills from the centre. */
export const RADIAL_FROM = -0.75 * Math.PI
export const RADIAL_TO = 1.25 * Math.PI

/** A part dragged brings every unpinned part under it along by this share of its step. */
export const DRAG_CARRY = 0.92
