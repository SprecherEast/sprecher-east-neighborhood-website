import { packGroups } from './groups'
import type { ViewNode } from './view'

type Moving = ViewNode & { vx?: number; vy?: number; vz?: number }

type Centre = { x: number; y: number; z: number; n: number }

/** The middle of each group of parts, by the key `keyOf` gives (sums and a count). */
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

function pullTo(node: Moving, x: number, y: number, pull: number) {
  if (node.x === undefined) return
  node.vx = (node.vx ?? 0) + (x - node.x) * pull
  node.vy = (node.vy ?? 0) + (y - (node.y ?? 0)) * pull
}

function pullToward(node: Moving, c: Centre | undefined, pull: number) {
  if (!c || c.n < 2 || node.x === undefined) return
  pullTo(node, c.x / c.n, c.y / c.n, pull)
  if (node.vz !== undefined) node.vz += (c.z / c.n - (node.z ?? 0)) * pull
}

/** How far a group of parts reaches per square root of its size, and the room kept between two groups. */
export const GROUP_SPREAD = 18
export const GROUP_GAP = 50
/** Room between an open area's own node and the nearest edge of its groups. */
export const BLOOM_GAP = 36

type Places = {
  /** Each group's place from the middle of its area's groups, by `area|group` */
  at: Map<string, { x: number; y: number }>
  /** How far each area's groups reach from their middle, by area */
  reach: Map<string, number>
}

/** Where each group of each open area settles, from the middle of its area (`packGroups`). */
function groupPlaces(nodes: readonly Moving[]): Places {
  const sizes = new Map<string, Map<string, number>>()
  for (const node of nodes) {
    if (node.part < 0) continue
    const area = sizes.get(node.cluster) ?? new Map<string, number>()
    sizes.set(node.cluster, area)
    area.set(node.group, (area.get(node.group) ?? 0) + 1)
  }
  const at = new Map<string, { x: number; y: number }>()
  const reach = new Map<string, number>()
  for (const [cluster, groups] of sizes) {
    const keys = [...groups.keys()]
    const radii = keys.map((key) => GROUP_SPREAD * Math.sqrt(groups.get(key) ?? 1))
    const places = packGroups(radii, GROUP_GAP)
    keys.forEach((key, i) => at.set(`${cluster}|${key}`, places[i]))
    reach.set(cluster, Math.max(...places.map((p, i) => Math.hypot(p.x, p.y) + radii[i])))
  }
  return { at, reach }
}

/**
 * Where an open area's groups gather: beyond its own node, on the side away from the root (held at the middle),
 * so the area spreads into the free room outside the map instead of piling onto its domain.
 */
export function bloomCentre(hub: { x?: number; y?: number; radius: number }, reach: number) {
  const x = hub.x ?? 0
  const y = hub.y ?? 0
  const d = Math.hypot(x, y)
  const [ux, uy] = d < 1 ? [0, -1] : [x / d, y / d]
  const out = hub.radius + BLOOM_GAP + reach
  return { x: x + ux * out, y: y + uy * out }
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
 * (`packGroups`, worked out when the nodes change) around the area's bloom (`bloomCentre`: beyond the area's own
 * node, away from the root), and gently toward the middle of its group, so a large area forms a few groups with
 * clear room between them in the free room outside the map. A part whose area's node is not drawn open gathers
 * round the middle of its area instead. A closed cluster that strays into an open one is moved out (`keepOut`).
 */
export function clusterForce(strength = 0.12) {
  let nodes: Moving[] = []
  let places: Places = { at: new Map(), reach: new Map() }
  let hubs = new Map<string, Moving>()
  const force = (alpha: number) => {
    const areas = centres(nodes, (n) => n.cluster)
    const branches = centres(nodes, (n) => `${n.cluster}|${n.group}`)
    const blooms = new Map<string, { x: number; y: number }>()
    for (const [cluster, hub] of hubs)
      blooms.set(cluster, bloomCentre(hub, places.reach.get(cluster) ?? 0))
    for (const node of nodes) {
      if (node.part < 0) continue
      const key = `${node.cluster}|${node.group}`
      const place = places.at.get(key)
      const bloom = blooms.get(node.cluster)
      const area = areas.get(node.cluster)
      if (bloom && place) pullTo(node, bloom.x + place.x, bloom.y + place.y, strength * 4 * alpha)
      else if (area && place && area.n > 1)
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
    hubs = new Map(
      all.filter((n) => n.level === 'cluster' && !n.collapsed).map((n) => [n.cluster, n]),
    )
  }
  return force
}

/** Whether a node is a part of an area drawn open, which its area's bloom places (so nothing else pulls it). */
export function inOpenArea(node: ViewNode, all: readonly ViewNode[]): boolean {
  return (
    node.part >= 0 &&
    all.some((n) => n.level === 'cluster' && !n.collapsed && n.cluster === node.cluster)
  )
}
