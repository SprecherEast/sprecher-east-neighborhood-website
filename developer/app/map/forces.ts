import { forceCollide, forceX, forceY, forceZ } from 'd3-force-3d'

import { clusterForce, inOpenArea } from './clusterForce'
import { nameRoom } from './nameRoom'
import { clusterReach, orbitForce, type Layout } from './orbits'
import type { ViewLink, ViewNode } from './view'

/** The part of a react-force-graph instance (2D or 3D) the forces are set on. */
export type ForceHost = {
  /** Reads a force by name, or sets it when `force` is given (null removes it) */
  d3Force(name: string, force?: unknown): unknown
}

type LinkForce = {
  distance(fn: (link: ViewLink) => number): LinkForce
  strength(fn: (link: ViewLink) => number): LinkForce
}
type ChargeForce = {
  strength(fn: (node: ViewNode) => number): ChargeForce
  distanceMax(d: number): ChargeForce
}

/** Two domains or more show their areas (Expand all), worked out once per node list. */
const expandedOf = new WeakMap<readonly ViewNode[], boolean>()
function expanded(all: readonly ViewNode[] | undefined): boolean {
  if (!all) return false
  let known = expandedOf.get(all)
  if (known === undefined) {
    known = all.filter((n) => n.level === 'module' && !n.collapsed).length >= 2
    expandedOf.set(all, known)
  }
  return known
}

const radiusOf = (end: ViewLink['source']) => (typeof end === 'string' ? 8 : end.radius)

/** How far a node sits from the one it was opened from: a part just outside its area's ring, an area further. */
function treeDistance(l: ViewLink): number {
  const from = typeof l.source === 'string' ? null : l.source
  if (from?.level === 'cluster') return radiusOf(l.source) + 46 + Math.sqrt(from.size) * 6
  // an area rests at its domain's reach, which grows with how many areas the domain holds
  if (from?.level === 'module') return clusterReach(from.size)
  return radiusOf(l.source) + radiusOf(l.target) + 120
}

/** A loose cross-link between nodes of different areas rests this much longer than the nodes' own sizes. */
const CROSS_SLACK = 150
/** A relationship inside one area rests this much longer than the nodes' own sizes. */
const WITHIN_SLACK = 40

/**
 * How long a line rests, by its kind: a line of the drill-down short (a part just outside its area, an area outside
 * its domain), a relationship inside one area a little longer than the dots are wide, and a loose cross-link between
 * areas longest, shortening a little as it stands for more relationships.
 */
export function restingLength(l: ViewLink): number {
  if (l.tree) return treeDistance(l)
  const base = radiusOf(l.source) + radiusOf(l.target)
  const [a, b] = [l.source, l.target]
  if (typeof a !== 'string' && typeof b !== 'string' && a.cluster === b.cluster && a.part >= 0)
    return base + WITHIN_SLACK
  return base + CROSS_SLACK - Math.min(60, 12 * Math.log2(Math.max(1, l.count)))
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
  { glide = 0 }: { glide?: number } = {},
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
  link?.distance(restingLength).strength((l) => {
    const weight = Math.min(1, 0.12 + 0.1 * Math.log2(1 + l.count))
    if (typeof l.source === 'string' || typeof l.target === 'string') return weight
    // the drill-down holds what a node opened close around it (the orbits place the root and the domains)
    // (in the mind map the rings place every level, so the tree's lines do not pull)
    if (l.tree)
      return layout === 'mind'
        ? 0
        : // an open area's bloom places its parts, so the line to each barely pulls
          l.source.level === 'cluster'
          ? 0.02
          : l.source.level === 'module'
            ? 0.05
            : 0
    // a relationship between domains (or the root) barely pulls: the orbits keep the star balanced
    const hub = (n: ViewNode) => n.level === 'root' || n.level === 'module'
    if (hub(l.source) || hub(l.target)) return weight * 0.02
    // in the mind map only parts pull on each other: the rings hold the domains and the areas
    if (layout === 'mind' && (l.source.part < 0 || l.target.part < 0)) return weight * 0.02
    // areas of different domains barely pull: each stays in its own domain's share of the circle
    if (
      l.source.level === 'cluster' &&
      l.target.level === 'cluster' &&
      l.source.module !== l.target.module
    )
      return weight * 0.0008
    // areas of one domain hold their places in its fan: a relationship between them pulls only a little
    if (l.source.level === 'cluster' && l.target.level === 'cluster' && layout === 'organic')
      return weight * 0.03
    // inside an open area the tree pulls gently, so its groups, not one hub, give it its shape
    if (l.source.cluster === l.target.cluster)
      return l.layer === 'structure' ? weight * 0.12 : weight
    // a line from a part out of its open area pulls only a little, so the area keeps its shape
    return l.source.part >= 0 || l.target.part >= 0 ? weight * 0.08 : weight * 0.3
  })
  host.d3Force(
    'collide',
    // an area keeps room for its name beside it, so names find a free place on the overview
    forceCollide<ViewNode>((node, _i, all) =>
      // in the mind map, and on Expand all (names along the spokes), the rings give the room; a hub keeps only a
      // little around it there
      node.part < 0
        ? node.radius + (layout === 'mind' ? 10 : expanded(all) ? 35 : 14 + node.label.length * 2.6)
        : node.radius + 8,
    ).iterations(2),
  )
  host.d3Force('cluster', layout === 'mind' ? null : clusterForce())
  // on Expand all the names run along the spokes: each area gets a lane for its own
  host.d3Force('lanes', layout === 'organic' ? nameRoom() : null)
  // a flat layout takes the screen's shape; a 3D one, which the reader turns, only a little of it
  const shape =
    dimensions === 3
      ? Math.min(1.3, Math.max(0.8, Math.sqrt(aspect)))
      : Math.min(2.5, Math.max(0.4, aspect))
  const stretch = shape ** 1.5
  // the root in the middle, the domains a balanced star around it; in the mind map every level on its ring
  // a tall screen (a phone) stretches the organic anchors up and down
  host.d3Force(
    'orbit',
    orbitForce(layout, { glide, tall: Math.min(1.6, Math.max(1, Math.sqrt(aspect))) }),
  )
  // the library's own centring force would shift every node to balance a lopsided map, off its place
  host.d3Force('center', null)
  // only the loose parts (outside an open area, which its bloom places) are pulled gently to the middle
  const middle = (n: ViewNode, all: readonly ViewNode[]) =>
    n.level === 'part' && !inOpenArea(n, all) ? 0.06 : 0
  host.d3Force(
    'x',
    forceX<ViewNode>(0).strength(
      (n: ViewNode, _i: number, all: ViewNode[]) => middle(n, all) * stretch,
    ),
  )
  host.d3Force(
    'y',
    forceY<ViewNode>(0).strength(
      (n: ViewNode, _i: number, all: ViewNode[]) => middle(n, all) / stretch,
    ),
  )
  host.d3Force('z', dimensions === 3 ? forceZ<ViewNode>(0).strength(0.1) : null)
}
