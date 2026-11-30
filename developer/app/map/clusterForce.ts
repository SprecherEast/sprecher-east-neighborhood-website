import { fanGroups, packGroups } from './groups'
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

/** Each group's place, by `area|group`: from the hub facing straight out for an open area, else from its middle. */
type Places = Map<string, { x: number; y: number }>

/**
 * Where each group of each area settles: round its hub, facing straight out (`fanGroups`), when the area is drawn
 * open; else round the middle of its parts (`packGroups`).
 */
function groupPlaces(nodes: readonly Moving[], hubs: Map<string, Moving>): Places {
  const sizes = new Map<string, Map<string, number>>()
  for (const node of nodes) {
    if (node.part < 0) continue
    const area = sizes.get(node.cluster) ?? new Map<string, number>()
    sizes.set(node.cluster, area)
    area.set(node.group, (area.get(node.group) ?? 0) + 1)
  }
  const at = new Map<string, { x: number; y: number }>()
  for (const [cluster, groups] of sizes) {
    const keys = [...groups.keys()]
    const radii = keys.map((key) => GROUP_SPREAD * Math.sqrt(groups.get(key) ?? 1))
    const hub = hubs.get(cluster)
    const places = hub ? fanGroups(radii, GROUP_GAP, hub.radius) : packGroups(radii, GROUP_GAP)
    keys.forEach((key, i) => at.set(`${cluster}|${key}`, places[i]))
  }
  return at
}

/** The direction straight out from the root (held at the middle) through an area's own node, as a unit vector. */
function outward(hub: { x?: number; y?: number }): { x: number; y: number } {
  const x = hub.x ?? 0
  const y = hub.y ?? 0
  const d = Math.hypot(x, y)
  return d < 1 ? { x: 0, y: -1 } : { x: x / d, y: y / d }
}

/** Room kept between a group's farthest part and a closed area beside it. */
const KEEP_OUT_MARGIN = 24

/**
 * Moves every closed cluster that sits inside a group of an open area (of two parts or more, by `area|group` in
 * `groups`) out toward the group's edge.
 */
function keepOut(nodes: readonly Moving[], groups: Map<string, Centre>, alpha: number) {
  const reach = new Map<string, number>()
  for (const node of nodes) {
    const key = `${node.cluster}|${node.group}`
    const c = groups.get(key)
    if (node.part < 0 || !c || c.n < 2 || node.x === undefined) continue
    const d = Math.hypot(node.x - c.x / c.n, (node.y ?? 0) - c.y / c.n) + node.radius
    reach.set(key, Math.max(reach.get(key) ?? 0, d))
  }
  for (const node of nodes) {
    if (node.part >= 0 || node.x === undefined) continue
    for (const [key, r] of reach) {
      const c = groups.get(key) as Centre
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
 * (worked out when the nodes change): round the area's own node, facing away from the root (`fanGroups`), and
 * gently toward the middle of its group, so a large area opens like a fan of a few groups with clear room between
 * them, into the free room outside the map. A part whose area's node is not drawn open gathers round the middle of
 * its area instead (`packGroups`). A closed cluster that strays into an open one is moved out (`keepOut`).
 */
export function clusterForce(strength = 0.12) {
  let nodes: Moving[] = []
  let places: Places = new Map()
  let hubs = new Map<string, Moving>()
  const force = (alpha: number) => {
    const areas = centres(nodes, (n) => n.cluster)
    const branches = centres(nodes, (n) => `${n.cluster}|${n.group}`)
    for (const node of nodes) {
      if (node.part < 0) continue
      const key = `${node.cluster}|${node.group}`
      const place = places.get(key)
      const hub = hubs.get(node.cluster)
      const area = areas.get(node.cluster)
      if (hub && place) {
        // the fan turned to face straight out from the root through the hub
        const u = outward(hub)
        const x = (hub.x ?? 0) + place.x * u.x - place.y * u.y
        const y = (hub.y ?? 0) + place.x * u.y + place.y * u.x
        pullTo(node, x, y, strength * 4 * alpha)
      } else if (area && place && area.n > 1)
        pullToward(
          node,
          { x: area.x + place.x * area.n, y: area.y + place.y * area.n, z: area.z, n: area.n },
          strength * 4 * alpha,
        )
      pullToward(node, branches.get(key), strength * 2 * alpha)
    }
    keepOut(nodes, branches, alpha)
  }
  force.initialize = (all: Moving[]) => {
    nodes = all
    hubs = new Map(
      all.filter((n) => n.level === 'cluster' && !n.collapsed).map((n) => [n.cluster, n]),
    )
    places = groupPlaces(all, hubs)
  }
  return force
}

/** The areas drawn open among `all`, worked out once per node list. */
const openAreasOf = new WeakMap<readonly ViewNode[], Set<string>>()

/** Whether a node is a part of an area drawn open, which its area's fan places (so nothing else pulls it). */
export function inOpenArea(node: ViewNode, all: readonly ViewNode[]): boolean {
  if (!(node.part >= 0) || !all) return false
  let open = openAreasOf.get(all)
  if (!open) {
    open = new Set(all.filter((n) => n.level === 'cluster' && !n.collapsed).map((n) => n.cluster))
    openAreasOf.set(all, open)
  }
  return open.has(node.cluster)
}
