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

/**
 * Where each node is drawn toward: the root at the middle; the domains evenly around it, a balanced star; every
 * area on the next ring, centred on its domain's angle, each in an arc as wide as it and its badge need; in the mind
 * map every part on the outer ring inside its area's arc. In the organic layout parts are left to the other forces.
 * In the mind map each domain's share of the circle, and each area's of its domain's, is in proportion to the leaf
 * parts it holds (`domainShares`), so a busy branch gets more room and no two branches cross.
 */
export function orbitTargets(nodes: readonly ViewNode[], layout: Layout): Map<string, Target> {
  const out = new Map<string, Target>()
  const mind = layout === 'mind'
  const domains = nodes.filter((n) => n.level === 'module')
  const at = (angle: number, r: number) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
  for (const n of nodes) if (n.level === 'root') out.set(n.id, { x: 0, y: 0, pull: 0.3 })
  const areasOf = (d: ViewNode) =>
    nodes.filter((n) => n.level === 'cluster' && n.module === d.module)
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
    areaLists.map((areas) => (mind ? areas.reduce((sum, a) => sum + leaves(a), 0) : areas.length)),
    layout,
  )
  const partCount = nodes.filter((n) => n.level === 'part').length
  const FILL = 0.85
  // an area's arc, in radians of its domain's share
  const arcs = areaLists.map((areas, i) => {
    const w = weights(areas)
    const total = w.reduce((sum, x) => sum + x, 0)
    return mind
      ? w.map((x) => (x / total) * shares[i].width * FILL)
      : // organic: as wide as its room, spread over the share by the ring's radius below
        areas.map((a) => room(a))
  })
  // the fullest domain's areas must fit side by side in its share of the circle
  const needed = mind
    ? Math.max(
        0,
        ...areaLists.flatMap((areas, i) =>
          areas.map((a, k) => room(a) / Math.max(1e-3, arcs[i][k])),
        ),
      )
    : Math.max(
        0,
        ...areaLists.map(
          (areas, i) => areas.reduce((sum, a) => sum + room(a), 0) / (shares[i].width * FILL),
        ),
      )
  const ring: { module: number; cluster: number; part: number } = {
    module: RINGS.module,
    cluster: Math.max(RINGS.cluster, needed),
    part: Math.max(RINGS.part, (partCount * 46) / (2 * Math.PI)),
  }
  ring.module = mind ? Math.max(RINGS.module, ring.cluster * 0.45) : RINGS.module
  ring.part = Math.max(ring.part, ring.cluster + 220)
  domains.forEach((domain, i) => {
    const angle = shares[i].angle
    out.set(domain.id, { ...at(angle, ring.module), pull: 0.3 })
    const areas = areaLists[i]
    const total = arcs[i].reduce((sum, x) => sum + x, 0)
    // organic: the areas' arcs (their room) are spread over the share; the mind map's are already in radians
    const spread = mind
      ? 1
      : Math.max(1, (shares[i].width * FILL * ring.cluster) / Math.max(1, total))
    const arcOf = (k: number) => (mind ? arcs[i][k] : (arcs[i][k] * spread) / ring.cluster)
    const span = mind ? total : (total * spread) / ring.cluster
    let from = angle - span / 2
    areas.forEach((area, k) => {
      const arc = arcOf(k)
      const a = from + arc / 2
      from += arc
      out.set(area.id, { ...at(a, ring.cluster), pull: 0.3 })
      if (!mind) return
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
export function orbitForce(layout: Layout, { glide = 0 }: { glide?: number } = {}) {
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
    byId = new Map(all.map((n) => [n.id, n]))
    targets = orbitTargets(all, layout)
    step = 0
    from = new Map(
      glide > 0
        ? all
            .filter((n) => n.x !== undefined && n.y !== undefined && n.level !== 'root')
            .map((n) => [n.id, { x: n.x as number, y: n.y as number }])
        : [],
    )
    // the root is held at the middle (the areas' push would carry it off); a reader's drag still moves it
    for (const node of all)
      if (node.level === 'root' && (node.fx === undefined || node.fx === null)) {
        node.fx = 0
        node.fy = 0
      }
  }
  return force
}
