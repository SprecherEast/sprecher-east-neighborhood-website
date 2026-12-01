import { GROUP_GAP, GROUP_SPREAD } from './clusterForce'
import type { ViewNode } from './view'

type Moving = ViewNode & { vx?: number; vy?: number }

/** How far out each level sits from the root: the domains, the areas, the parts. */
export const RINGS = { module: 190, cluster: 400, part: 620 } as const

/** Room kept on the area ring between two neighbouring areas, for their count badges, in graph units. */
const AREA_GAP = 30

/** The layout's shape: organic (a star of domains, the rest free) or a mind map (every level on its ring). */
export type Layout = 'organic' | 'mind'

type Target = { x: number; y: number; pull: number }

/**
 * Where each node is drawn toward: the root at the middle; the domains evenly around it, a balanced star; every
 * area on the next ring, centred on its domain's angle, each in an arc as wide as it and its badge need; in the mind
 * map every part on the outer ring inside its area's arc. In the organic layout parts are left to the other forces.
 */
export function orbitTargets(nodes: readonly ViewNode[], layout: Layout): Map<string, Target> {
  const out = new Map<string, Target>()
  const mind = layout === 'mind'
  const domains = nodes.filter((n) => n.level === 'module')
  const at = (angle: number, r: number) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
  for (const n of nodes) if (n.level === 'root') out.set(n.id, { x: 0, y: 0, pull: 0.3 })
  const areasOf = (d: ViewNode) =>
    nodes.filter((n) => n.level === 'cluster' && n.module === d.module)
  // each area takes room on its ring by its size, its count badge included, so neighbours never meet; an open area
  // as wide as the fan of groups it opens (`clusterForce`)
  const shownParts = (area: ViewNode) =>
    nodes.filter((n) => n.level === 'part' && n.cluster === area.cluster).length
  const room = (area: ViewNode) =>
    area.collapsed
      ? 2 * area.radius + AREA_GAP
      : 2 * (area.radius + GROUP_GAP + GROUP_SPREAD * Math.sqrt(shownParts(area))) + AREA_GAP
  const shares = domainShares(domains.map((d) => areasOf(d).length))
  const partCount = nodes.filter((n) => n.level === 'part').length
  const ring: { module: number; cluster: number; part: number } = {
    module: RINGS.module,
    // the fullest domain's areas must fit side by side in its share of the circle
    cluster: Math.max(
      RINGS.cluster,
      ...domains.map(
        (d, i) => areasOf(d).reduce((sum, a) => sum + room(a), 0) / (shares[i].width * 0.85),
      ),
    ),
    part: Math.max(RINGS.part, (partCount * 46) / (2 * Math.PI)),
  }
  ring.module = mind ? Math.max(RINGS.module, ring.cluster * 0.45) : RINGS.module
  ring.part = Math.max(ring.part, ring.cluster + 220)
  domains.forEach((domain, i) => {
    const angle = shares[i].angle
    out.set(domain.id, { ...at(angle, ring.module), pull: 0.3 })
    const areas = areasOf(domain)
    const total = areas.reduce((sum, a) => sum + room(a), 0)
    // the areas centred on their domain's angle, each in an arc as wide as its room, spread over the domain's share
    const spread = Math.max(1, (shares[i].width * 0.85 * ring.cluster) / Math.max(1, total))
    let from = angle - (total * spread) / ring.cluster / 2
    areas.forEach((area) => {
      const arc = (room(area) * spread) / ring.cluster
      const a = from + arc / 2
      from += arc
      out.set(area.id, { ...at(a, ring.cluster), pull: 0.3 })
      if (!mind) return
      const parts = nodes.filter((n) => n.level === 'part' && n.cluster === area.cluster)
      parts.forEach((part, k) => {
        const p = a - arc / 2 + (arc * (k + 0.5)) / parts.length
        out.set(part.id, { ...at(p, ring.part + (k % 3) * 26), pull: 0.2 })
      })
    })
  })
  return out
}

/** The least share of the circle a domain takes on Expand all, so a domain of one area still has room. */
const MIN_SHARE = 0.3 * Math.PI

/**
 * Each domain's share of the circle and the angle at its middle, the first at the top and the rest clockwise: equal
 * while at most one domain shows its areas, so the star of domains stays balanced; once two or more do (Expand
 * all), in proportion to how many areas each shows, with a floor, so the areas fill the whole circle.
 */
export function domainShares(areaCounts: readonly number[]): { angle: number; width: number }[] {
  const n = Math.max(1, areaCounts.length)
  const open = areaCounts.filter((c) => c > 0).length
  const total = areaCounts.reduce((sum, c) => sum + c, 0)
  const widths =
    open < 2
      ? areaCounts.map(() => (Math.PI * 2) / n)
      : areaCounts.map((c) => MIN_SHARE + ((Math.PI * 2 - n * MIN_SHARE) * c) / total)
  let from = -Math.PI / 2 - (widths[0] ?? 0) / 2
  return widths.map((width) => {
    const angle = from + width / 2
    from += width
    return { angle, width }
  })
}

/**
 * The force that draws each node toward its target (`orbitTargets`), worked out again when the nodes change: the
 * root, the domains and the areas held firmly (and in the mind map the parts too), the rest pulled as the layout
 * cools. The pulls stay at 0.3 or under: a stronger spring overshoots and the layout ends off its places.
 */
export function orbitForce(layout: Layout) {
  let nodes: Moving[] = []
  let targets = new Map<string, Target>()
  const force = (alpha: number) => {
    for (const node of nodes) {
      const t = targets.get(node.id)
      // a pinned node (fx set; the library writes null when it is not) stays where it is
      if (!t || node.x === undefined || (node.fx !== undefined && node.fx !== null)) continue
      // the mind map holds every node on its ring; the organic layout holds the root, the domains and the areas on
      // their places, and lets the parts settle by the other forces
      if (layout === 'mind' || node.level !== 'part') {
        // held firmly on its place: most of its other motion is damped away
        node.vx = (node.vx ?? 0) * 0.2 + (t.x - node.x) * t.pull
        node.vy = (node.vy ?? 0) * 0.2 + (t.y - (node.y ?? 0)) * t.pull
        continue
      }
      node.vx = (node.vx ?? 0) + (t.x - node.x) * t.pull * alpha
      node.vy = (node.vy ?? 0) + (t.y - (node.y ?? 0)) * t.pull * alpha
    }
  }
  force.initialize = (all: Moving[]) => {
    nodes = all
    targets = orbitTargets(all, layout)
    // the root is held at the middle (the areas' push would carry it off); a reader's drag still moves it
    for (const node of all)
      if (node.level === 'root' && (node.fx === undefined || node.fx === null)) {
        node.fx = 0
        node.fy = 0
      }
  }
  return force
}
