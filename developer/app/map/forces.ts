import { forceCollide, forceX, forceY, forceZ } from 'd3-force-3d'

import type { ViewLink, ViewNode } from './view'

/** The part of a react-force-graph instance (2D or 3D) the forces are set on. */
export type ForceHost = {
  /** Reads a force by name, or sets it when `force` is given (null removes it) */
  d3Force(name: string, force?: unknown): unknown
}

type Moving = ViewNode & { vx?: number; vy?: number; vz?: number }

/**
 * Pulls the parts of each open cluster toward the middle of that cluster, so an opened area stays together as a
 * group of its own instead of mixing into its neighbours. Closed clusters are single nodes and are left alone.
 */
export function clusterForce(strength = 0.18) {
  let nodes: Moving[] = []
  const force = (alpha: number) => {
    const centres = new Map<string, { x: number; y: number; z: number; n: number }>()
    for (const node of nodes) {
      if (node.part < 0 || node.x === undefined) continue
      const c = centres.get(node.cluster) ?? { x: 0, y: 0, z: 0, n: 0 }
      c.x += node.x
      c.y += node.y ?? 0
      c.z += node.z ?? 0
      c.n += 1
      centres.set(node.cluster, c)
    }
    const pull = strength * alpha
    for (const node of nodes) {
      const c = node.part >= 0 ? centres.get(node.cluster) : undefined
      if (!c || c.n < 2 || node.x === undefined) continue
      node.vx = (node.vx ?? 0) + (c.x / c.n - node.x) * pull
      node.vy = (node.vy ?? 0) + (c.y / c.n - (node.y ?? 0)) * pull
      if (node.vz !== undefined) node.vz += (c.z / c.n - (node.z ?? 0)) * pull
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
      const sameCluster =
        typeof l.source !== 'string' &&
        typeof l.target !== 'string' &&
        l.source.cluster === l.target.cluster
      const weight = Math.min(1, 0.12 + 0.1 * Math.log2(1 + l.count))
      return sameCluster ? weight : weight * 0.3
    })
  host.d3Force(
    'collide',
    forceCollide<ViewNode>((node) => node.radius + (node.part < 0 ? 22 : 6)).iterations(2),
  )
  host.d3Force('cluster', clusterForce())
  const shape = Math.min(2.5, Math.max(0.4, aspect))
  host.d3Force('x', forceX<ViewNode>(0).strength(0.1 * Math.sqrt(shape)))
  host.d3Force('y', forceY<ViewNode>(0).strength(0.1 / Math.sqrt(shape)))
  host.d3Force('z', dimensions === 3 ? forceZ<ViewNode>(0).strength(0.1) : null)
}
