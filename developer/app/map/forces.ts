import { forceCollide, forceX, forceY, forceZ } from 'd3-force-3d'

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

/**
 * Pulls the parts of each open cluster toward the middle of that cluster, and harder toward the middle of their
 * branch in it, so an opened area stays together and a large one forms a few readable groups instead of mixing
 * into its neighbours. Closed clusters are single nodes and are left alone.
 */
export function clusterForce(strength = 0.12) {
  let nodes: Moving[] = []
  const force = (alpha: number) => {
    const areas = centres(nodes, (n) => n.cluster)
    const branches = centres(nodes, (n) => `${n.cluster}|${n.group}`)
    for (const node of nodes) {
      if (node.part < 0) continue
      pullToward(node, areas.get(node.cluster), strength * alpha)
      pullToward(node, branches.get(`${node.cluster}|${node.group}`), strength * 2.4 * alpha)
    }
  }
  force.initialize = (all: Moving[]) => {
    nodes = all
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

/**
 * The layout's forces: nodes push apart in proportion to their size and never overlap; a line pulls harder the
 * more relationships it stands for, so areas that depend on each other a lot settle side by side; the parts of an
 * open cluster hold together; and a gentle pull to the middle keeps loose nodes from drifting off. The pull is
 * shaped by the screen's `aspect` (height over width), so the map settles tall on a phone and wide on a desktop.
 */
export function configureForces(host: ForceHost, dimensions: 2 | 3, aspect = 1) {
  const charge = host.d3Force('charge') as ChargeForce | undefined
  charge?.strength((node) => -120 - node.radius * node.radius * 3).distanceMax(380)
  const link = host.d3Force('link') as LinkForce | undefined
  link
    ?.distance((l) => radiusOf(l.source) + radiusOf(l.target) + 40)
    .strength((l) => {
      const weight = Math.min(1, 0.12 + 0.1 * Math.log2(1 + l.count))
      if (typeof l.source === 'string' || typeof l.target === 'string') return weight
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
      node.part < 0 ? node.radius + 14 + node.label.length * 2.6 : node.radius + 6,
    ).iterations(2),
  )
  host.d3Force('cluster', clusterForce())
  const shape = Math.min(2.5, Math.max(0.4, aspect))
  const stretch = shape ** 1.5
  host.d3Force('x', forceX<ViewNode>(0).strength(0.1 * stretch))
  host.d3Force('y', forceY<ViewNode>(0).strength(0.1 / stretch))
  host.d3Force('z', dimensions === 3 ? forceZ<ViewNode>(0).strength(0.1) : null)
}
