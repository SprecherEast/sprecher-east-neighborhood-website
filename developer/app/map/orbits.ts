import { parentId } from './carry'
import { GROUP_GAP, GROUP_SPREAD } from './clusterForce'
import { isPinned } from './pins'
import type { ViewNode } from './view'

type Moving = ViewNode & { vx?: number; vy?: number }

/** How far out each level sits from the root: the domains, the areas, the parts. */
export const RINGS = { module: 190, cluster: 400, part: 620 } as const

/** Room kept on the area ring between two neighbouring areas, for their count badges, in graph units. */
const AREA_GAP = 30

/** The layout's shape: organic (a star of domains, the rest free) or a mind map (every level on its ring). */
export type Layout = 'organic' | 'mind'

type Target = { x: number; y: number; pull: number }

/** The least share of an area's weight, against the mean of its domain's, so a lone leaf still has an arc to stand in. */
const LEAST_AREA_WEIGHT = 0.3

/** How far a domain's areas rest from it, in graph units: a line of the drill-down from the domain to each. */
export const clusterReach = (areas: number) => 150 + 4 * Math.min(areas, 20)

/** The room one area takes across its spoke, for its badge and the lane its name runs in, in graph units. */
const LANE = 72
/** How far every second area of a domain sits further out, so a group reads as a loose garland, not a row. */
const STAGGER = 60
/** How far beyond its domain the areas' arc stands, in graph units. */
const ARC_OUT = 170

/**
 * The organic layout's places: the root at the middle and the domains evenly round it on an anchor circle, far out
 * enough that the fan of areas beyond each domain, a lane to every name that runs outward along its spoke, fits
 * the domain's share of the circle. For each area a soft bias point in that fan; the forces (collision, the lines
 * to the domain, the relationships between areas) settle each area round its point.
 */
function organicTargets(
  domains: readonly ViewNode[],
  areasOf: (d: ViewNode) => ViewNode[],
  out: Map<string, Target>,
  tall: number,
) {
  const n = domains.length
  const counts = domains.map((d) => areasOf(d).length)
  // the anchor circle: out of the way of the root, and wide enough that the fullest fan fits its share
  const sector = ((2 * Math.PI) / n) * 0.7
  const radius = Math.max(
    RINGS.module,
    ...counts.map((c) => (c * LANE) / Math.max(0.4, sector) - ARC_OUT),
  )
  domains.forEach((domain, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n
    // a tall screen stretches the anchor circle up and down, so the map fills it
    const at = (a: number, r: number) => ({ x: Math.cos(a) * r, y: Math.sin(a) * r * tall })
    out.set(domain.id, { ...at(angle, radius), pull: 0.3 })
    const areas = areasOf(domain)
    const step = LANE / (radius + ARC_OUT)
    areas.forEach((area, k) => {
      const a = angle + (k - (areas.length - 1) / 2) * step
      out.set(area.id, { ...at(a, radius + ARC_OUT + (k % 2) * STAGGER), pull: AREA_PULL })
    })
  })
}

/** Nearer the middle than this, an area has not been placed yet, in graph units. */
const UNPLACED = 150

/** How hard an area is drawn to its bias point, as the layout cools. */
const AREA_PULL = 0.15

/**
 * Where each node is drawn toward: the root at the middle; the domains evenly around it; in the organic layout the
 * areas are left to the forces round their domain (`organicTargets`); in the mind map every area on its ring, in an
 * arc as wide as its share of its domain's, and every part on the outer ring inside its area's arc. Each domain's
 * share of the circle, and each area's of its domain's, is in proportion to the leaf parts it holds
 * (`domainShares`), so a busy branch gets more room and no two branches cross.
 */
export function orbitTargets(
  nodes: readonly ViewNode[],
  layout: Layout,
  { tall = 1 }: { tall?: number } = {},
): Map<string, Target> {
  const out = new Map<string, Target>()
  const domains = nodes.filter((n) => n.level === 'module')
  const at = (angle: number, r: number) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
  for (const n of nodes) if (n.level === 'root') out.set(n.id, { x: 0, y: 0, pull: 0.3 })
  const areasOf = (d: ViewNode) =>
    nodes.filter((n) => n.level === 'cluster' && n.module === d.module)
  if (layout === 'organic') {
    organicTargets(domains, areasOf, out, tall)
    return out
  }
  const partsOf = new Map<string, ViewNode[]>()
  for (const n of nodes)
    if (n.level === 'part') partsOf.set(n.cluster, [...(partsOf.get(n.cluster) ?? []), n])
  // each area takes room on its ring by its size, its count badge included, so neighbours never meet; an open area
  // as wide as the fan of groups it opens (`clusterForce`)
  const shownParts = (area: ViewNode) => partsOf.get(area.cluster)?.length ?? 0
  const room = (area: ViewNode) =>
    area.collapsed
      ? 2 * area.radius + AREA_GAP
      : 2 * (area.radius + GROUP_GAP + GROUP_SPREAD * Math.sqrt(shownParts(area))) + AREA_GAP
  /** The leaf parts an area holds: what it shows when open, what it counts when closed. */
  const leaves = (area: ViewNode) => Math.max(1, area.collapsed ? area.size : shownParts(area))
  /** An area's weight in its domain's share: its leaves, never under a part of the domain's mean. */
  const weights = (areas: ViewNode[]) => {
    const mean = areas.reduce((sum, a) => sum + leaves(a), 0) / Math.max(1, areas.length)
    return areas.map((a) => Math.max(leaves(a), mean * LEAST_AREA_WEIGHT))
  }
  const areaLists = domains.map(areasOf)
  const shares = domainShares(
    areaLists.map((areas) => areas.reduce((sum, a) => sum + leaves(a), 0)),
    layout,
  )
  const partCount = nodes.filter((n) => n.level === 'part').length
  const FILL = 0.85
  // an area's arc, in radians
  const arcs = areaLists.map((areas, i) => {
    const w = weights(areas)
    const total = w.reduce((sum, x) => sum + x, 0)
    return w.map((x) => (x / total) * shares[i].width * FILL)
  })
  // the fullest area must fit its arc
  const needed = Math.max(
    0,
    ...areaLists.flatMap((areas, i) => areas.map((a, k) => room(a) / Math.max(1e-3, arcs[i][k]))),
  )
  const cluster = Math.max(RINGS.cluster, needed)
  const ring = {
    module: Math.max(RINGS.module, cluster * 0.45),
    cluster,
    part: Math.max(RINGS.part, (partCount * 46) / (2 * Math.PI), cluster + 220),
  }
  domains.forEach((domain, i) => {
    const angle = shares[i].angle
    out.set(domain.id, { ...at(angle, ring.module), pull: 0.3 })
    const total = arcs[i].reduce((sum, x) => sum + x, 0)
    let from = angle - total / 2
    areaLists[i].forEach((area, k) => {
      const arc = arcs[i][k]
      const a = from + arc / 2
      from += arc
      out.set(area.id, { ...at(a, ring.cluster), pull: 0.3 })
      const parts = partsOf.get(area.cluster) ?? []
      parts.forEach((part, j) => {
        const p = a - arc / 2 + (arc * (j + 0.5)) / parts.length
        out.set(part.id, { ...at(p, ring.part + (j % 3) * 26), pull: 0.2 })
      })
    })
  })
  return out
}

/** The least share of the circle a domain takes in the mind map, so a domain with next to nothing still has room. */
const MIN_SHARE = 0.12 * Math.PI

/**
 * Each domain's share of the circle and the angle at its middle, the first at the top and the rest clockwise. The
 * organic layout splits the circle evenly, so the domains stand as anchors evenly round the centre. The mind map
 * splits it in proportion to `weights` (the leaf parts each domain holds), with a floor, so a busy branch gets more
 * room and the branches, each in its own sector, never cross.
 */
export function domainShares(
  weights: readonly number[],
  layout: Layout,
): { angle: number; width: number }[] {
  const n = Math.max(1, weights.length)
  const total = weights.reduce((sum, c) => sum + c, 0)
  const widths =
    layout === 'organic' || total === 0
      ? weights.map(() => (Math.PI * 2) / n)
      : weights.map((c) => MIN_SHARE + ((Math.PI * 2 - n * MIN_SHARE) * c) / total)
  let from = -Math.PI / 2 - (widths[0] ?? 0) / 2
  return widths.map((width) => {
    const angle = from + width / 2
    from += width
    return { angle, width }
  })
}

/** How many layout steps a switch between the two layouts takes to carry the nodes to their new places. */
export const GLIDE_TICKS = 45

/** Slow at both ends, quick in the middle. */
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * The force that draws each node toward its target (`orbitTargets`), worked out again when the nodes change: the
 * root, the domains and the areas held firmly (and in the mind map the parts too), the rest pulled as the layout
 * cools. The pulls stay at 0.3 or under: a stronger spring overshoots and the layout ends off its places.
 */
export function orbitForce(
  layout: Layout,
  { glide = 0, tall = 1 }: { glide?: number; tall?: number } = {},
) {
  let nodes: Moving[] = []
  let targets = new Map<string, Target>()
  // a switch of layout carries the nodes from where they are to their places over `glide` steps
  let from = new Map<string, { x: number; y: number }>()
  let step = 0
  let byId = new Map<string, Moving>()
  /**
   * Where a node is drawn toward now: its target, carried by the hub it hangs from when the reader has pinned that
   * hub away from its own target (a dragged domain brings its areas, an area its parts), and where it is pinned
   * itself.
   */
  const placeOf = (node: Moving, memo: Map<string, Target>): Target | undefined => {
    const t = targets.get(node.id)
    if (!t) return undefined
    const known = memo.get(node.id)
    if (known) return known
    const up = parentId(node)
    const parent = up === null ? undefined : byId.get(up)
    const above = parent && targets.get(parent.id)
    const carried = parent && above ? placeOf(parent, memo) : undefined
    const place =
      isPinned(node) && node.fx !== undefined && node.fy !== undefined
        ? { ...t, x: node.fx as number, y: node.fy as number }
        : carried && above
          ? { ...t, x: t.x + carried.x - above.x, y: t.y + carried.y - above.y }
          : t
    memo.set(node.id, place)
    return place
  }
  const force = (alpha: number) => {
    step += 1
    const memo = new Map<string, Target>()
    for (const node of nodes) {
      const start = from.get(node.id)
      const t = placeOf(node, memo)
      if (start && t && step <= glide && (node.fx === undefined || node.fx === null)) {
        const s = easeInOut(step / glide)
        node.x = start.x + (t.x - start.x) * s
        node.y = start.y + (t.y - start.y) * s
        node.vx = node.vy = 0
        continue
      }
      // a pinned node (fx set; the library writes null when it is not) stays where it is
      if (!t || node.x === undefined || (node.fx !== undefined && node.fx !== null)) continue
      // the mind map holds every node on its ring; the organic layout holds the root and the domains on their anchors,
      // and lets the areas and the parts settle by the other forces round them
      if (layout === 'mind' || (node.level !== 'part' && node.level !== 'cluster')) {
        // held firmly on its place: most of its other motion is damped away
        node.vx = (node.vx ?? 0) * 0.2 + (t.x - node.x) * t.pull
        node.vy = (node.vy ?? 0) * 0.2 + (t.y - (node.y ?? 0)) * t.pull
        continue
      }
      // an organic area is drawn to its bias point at a steady strength, so the cross-links cannot carry its group
      // off its domain's outer side; a part is drawn as the layout cools
      const strength = node.level === 'cluster' ? t.pull : t.pull * alpha
      node.vx = (node.vx ?? 0) + (t.x - node.x) * strength
      node.vy = (node.vy ?? 0) + (t.y - (node.y ?? 0)) * strength
    }
  }
  force.initialize = (all: Moving[]) => {
    nodes = all
    byId = new Map(all.map((n) => [n.id, n]))
    targets = orbitTargets(all, layout, { tall })
    step = 0
    from = new Map(
      glide > 0
        ? all
            .filter((n) => n.x !== undefined && n.y !== undefined && n.level !== 'root')
            .map((n) => [n.id, { x: n.x as number, y: n.y as number }])
        : [],
    )
    // a new organic area still bunched at the middle starts on its bias point, so areas heading out from one spot
    // never cross each other on the way and end up in each other's lanes
    if (layout === 'organic' && glide === 0)
      for (const node of all) {
        const t = node.level === 'cluster' ? targets.get(node.id) : undefined
        if (t && Math.hypot(node.x ?? 0, node.y ?? 0) < UNPLACED)
          Object.assign(node, { x: t.x, y: t.y })
      }
    // the root is held at the middle (the areas' push would carry it off); a reader's drag still moves it
    for (const node of all)
      if (node.level === 'root' && (node.fx === undefined || node.fx === null)) {
        node.fx = 0
        node.fy = 0
      }
  }
  return force
}
