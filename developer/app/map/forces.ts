import { forceCollide, forceX, forceY, forceZ } from 'd3-force-3d'

import { packGroups } from './groups'
import { orbitForce, type Layout } from './orbits'
import type { ViewLink, ViewNode } from './view'

/** The part of a react-force-graph instance (2D or 3D) the forces are set on. */
export type ForceHost = {
  /** Reads a force by name, or sets it when `force` is given (null removes it) */
  d3Force(name: string, force?: unknown): unknown
}

type Moving = ViewNode & { vx?: number; vy?: number; vz?: number }

type Centre = { x: number; y: number; z: number; n: number }

/** The middle of each group of parts, by the key `keyOf` gives. */
function centres(nodes: readonly Moving[], keyOf: (node: Moving) => string) {
  const out = new Map<string, Centre>()
  for (const node of nodes) {
    if (node.part < 0 || node.x === undefined) continue
    const key = keyOf(node)
    const c = out.get(key) ?? { x: 0, y: 0, z: 0, n: 0 }
    c.x += node.x
    c.y += node.y ?? 0
    c.z += node.z ?? 0
    c.n += 1
    out.set(key, c)
  }
  return out
}

function pullToward(node: Moving, c: Centre | undefined, pull: number) {
  if (!c || c.n < 2 || node.x === undefined) return
  node.vx = (node.vx ?? 0) + (c.x / c.n - node.x) * pull
  node.vy = (node.vy ?? 0) + (c.y / c.n - (node.y ?? 0)) * pull
  if (node.vz !== undefined) node.vz += (c.z / c.n - (node.z ?? 0)) * pull
}

/** How far a group of parts reaches per square root of its size, and the room kept between two groups. */
export const GROUP_SPREAD = 13
export const GROUP_GAP = 34

/** Where each group of each open area settles, from the middle of its area (`packGroups`), by `area|group`. */
function groupPlaces(nodes: readonly Moving[]) {
  const sizes = new Map<string, Map<string, number>>()
  for (const node of nodes) {
    if (node.part < 0) continue
    const area = sizes.get(node.cluster) ?? new Map<string, number>()
    sizes.set(node.cluster, area)
    area.set(node.group, (area.get(node.group) ?? 0) + 1)
  }
  const out = new Map<string, { x: number; y: number }>()
  for (const [cluster, groups] of sizes) {
    const keys = [...groups.keys()]
    const at = packGroups(
      keys.map((key) => GROUP_SPREAD * Math.sqrt(groups.get(key) ?? 1)),
      GROUP_GAP,
    )
    keys.forEach((key, i) => out.set(`${cluster}|${key}`, at[i]))
  }
  return out
}

/** Room kept between an open area's farthest part and a closed area beside it. */
const KEEP_OUT_MARGIN = 24

/** Moves every closed cluster that sits inside an open area (of two parts or more) out toward its edge. */
function keepOut(nodes: readonly Moving[], areas: Map<string, Centre>, alpha: number) {
  const reach = new Map<string, number>()
  for (const node of nodes) {
    const c = areas.get(node.cluster)
    if (node.part < 0 || !c || c.n < 2 || node.x === undefined) continue
    const d = Math.hypot(node.x - c.x / c.n, (node.y ?? 0) - c.y / c.n) + node.radius
    reach.set(node.cluster, Math.max(reach.get(node.cluster) ?? 0, d))
  }
  for (const node of nodes) {
    if (node.part >= 0 || node.x === undefined) continue
    for (const [key, r] of reach) {
      const c = areas.get(key) as Centre
      const dx = node.x - c.x / c.n
      const dy = (node.y ?? 0) - c.y / c.n
      const d = Math.hypot(dx, dy) || 1
      const room = r + node.radius + KEEP_OUT_MARGIN
      if (d >= room) continue
      node.vx = (node.vx ?? 0) + (dx / d) * (room - d) * alpha * 0.5
      node.vy = (node.vy ?? 0) + (dy / d) * (room - d) * alpha * 0.5
    }
  }
}

/**
 * Holds each open cluster together and sets its groups apart: every part is pulled toward its group's own place
 * around the middle of its area (`packGroups`, worked out when the nodes change), and gently toward the middle of
 * its group, so a large area forms a few groups with clear room between them instead of one mixed field. A closed
 * cluster that strays into an open one is moved out of it (`keepOut`).
 */
export function clusterForce(strength = 0.12) {
  let nodes: Moving[] = []
  let places = new Map<string, { x: number; y: number }>()
  const force = (alpha: number) => {
    const areas = centres(nodes, (n) => n.cluster)
    const branches = centres(nodes, (n) => `${n.cluster}|${n.group}`)
    for (const node of nodes) {
      if (node.part < 0) continue
      const key = `${node.cluster}|${node.group}`
      const area = areas.get(node.cluster)
      const place = places.get(key)
      if (area && place && area.n > 1)
        pullToward(
          node,
          { x: area.x + place.x * area.n, y: area.y + place.y * area.n, z: area.z, n: area.n },
          strength * 4 * alpha,
        )
      pullToward(node, branches.get(key), strength * 2 * alpha)
    }
    keepOut(nodes, areas, alpha)
  }
  force.initialize = (all: Moving[]) => {
    nodes = all
    places = groupPlaces(all)
  }
  return force
}

type LinkForce = {
  distance(fn: (link: ViewLink) => number): LinkForce
  strength(fn: (link: ViewLink) => number): LinkForce
}
type ChargeForce = {
  strength(fn: (node: ViewNode) => number): ChargeForce
  distanceMax(d: number): ChargeForce
}

const radiusOf = (end: ViewLink['source']) => (typeof end === 'string' ? 8 : end.radius)

/** How far a node sits from the one it was opened from: a part just outside its area's ring, an area further. */
function treeDistance(l: ViewLink): number {
  const from = typeof l.source === 'string' ? null : l.source
  if (from?.level === 'cluster') return radiusOf(l.source) + 46 + Math.sqrt(from.size) * 6
  return radiusOf(l.source) + radiusOf(l.target) + 120
}

/**
 * The layout's forces: nodes push apart in proportion to their size and never overlap; a line pulls harder the
 * more relationships it stands for, so areas that depend on each other a lot settle side by side; the parts of an
 * open cluster hold together; and a gentle pull to the middle keeps loose nodes from drifting off. The pull is
 * shaped by the screen's `aspect` (height over width), so the map settles tall on a phone and wide on a desktop.
 * The root sits in the middle with the domains a balanced star around it; the mind map (`layout`) holds every level
 * on a ring of its own (`orbits.ts`).
 */
export function configureForces(
  host: ForceHost,
  dimensions: 2 | 3,
  aspect = 1,
  layout: Layout = 'organic',
) {
  const charge = host.d3Force('charge') as ChargeForce | undefined
  // the parts of an open area push apart gently, so their groups, not the push, give the area its shape
  charge
    ?.strength((node) =>
      node.part >= 0
        ? -30 - node.radius * node.radius
        : // in the mind map the rings space the hubs, so they push each other only a little
          (layout === 'mind' ? 0.3 : 1) * (-120 - node.radius * node.radius * 1.5),
    )
    .distanceMax(380)
  const link = host.d3Force('link') as LinkForce | undefined
  link
    ?.distance((l) => (l.tree ? treeDistance(l) : radiusOf(l.source) + radiusOf(l.target) + 40))
    .strength((l) => {
      const weight = Math.min(1, 0.12 + 0.1 * Math.log2(1 + l.count))
      if (typeof l.source === 'string' || typeof l.target === 'string') return weight
      // the drill-down holds what a node opened close around it (the orbits place the root and the domains)
      // (in the mind map the rings place every level, so the tree's lines do not pull)
      if (l.tree)
        return layout === 'mind'
          ? 0
          : l.source.level === 'cluster'
            ? 0.6
            : l.source.level === 'module'
              ? 0.15
              : 0
      // a relationship between domains (or the root) barely pulls: the orbits keep the star balanced
      const hub = (n: ViewNode) => n.level === 'root' || n.level === 'module'
      if (hub(l.source) || hub(l.target)) return weight * 0.02
      // in the mind map only parts pull on each other: the rings hold the domains and the areas
      if (layout === 'mind' && (l.source.part < 0 || l.target.part < 0)) return weight * 0.02
      // inside an open area the tree pulls gently, so its groups, not one hub, give it its shape
      if (l.source.cluster === l.target.cluster)
        return l.layer === 'structure' ? weight * 0.12 : weight
      // a line from a part out of its open area pulls only a little, so the area keeps its shape
      return l.source.part >= 0 || l.target.part >= 0 ? weight * 0.08 : weight * 0.3
    })
  host.d3Force(
    'collide',
    // an area keeps room for its name beside it, so names find a free place on the overview
    forceCollide<ViewNode>((node) =>
      // in the mind map the rings give the room; a hub keeps only a little around it there
      node.part < 0
        ? node.radius + (layout === 'mind' ? 10 : 14 + node.label.length * 2.6)
        : node.radius + 6,
    ).iterations(2),
  )
  host.d3Force('cluster', layout === 'mind' ? null : clusterForce())
  // a flat layout takes the screen's shape; a 3D one, which the reader turns, only a little of it
  const shape =
    dimensions === 3
      ? Math.min(1.3, Math.max(0.8, Math.sqrt(aspect)))
      : Math.min(2.5, Math.max(0.4, aspect))
  const stretch = shape ** 1.5
  // the root in the middle, the domains a balanced star around it; in the mind map every level on its ring
  host.d3Force('orbit', orbitForce(layout))
  // the library's own centring force would shift every node to balance a lopsided map, off its place
  host.d3Force('center', null)
  // only the parts are pulled gently to the middle: the rest have places of their own
  const middle = (n: ViewNode) => (n.level === 'part' ? 0.06 : 0)
  host.d3Force(
    'x',
    forceX<ViewNode>(0).strength((n: ViewNode) => middle(n) * stretch),
  )
  host.d3Force(
    'y',
    forceY<ViewNode>(0).strength((n: ViewNode) => middle(n) / stretch),
  )
  host.d3Force('z', dimensions === 3 ? forceZ<ViewNode>(0).strength(0.1) : null)
}
