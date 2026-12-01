import type { ViewNode } from './view'

type Moving = ViewNode & { vx?: number; vy?: number }

/** How far out each level sits from the root: the domains, the areas, the parts. */
export const RINGS = { module: 190, cluster: 400, part: 620 } as const

/** How far out the second row of a large domain's areas sits in the organic layout, so neighbours never meet. */
const ORGANIC_ROW = 110

/** The layout's shape: organic (a star of domains, the rest free) or a mind map (every level on its ring). */
export type Layout = 'organic' | 'mind'

type Target = { x: number; y: number; pull: number }

/**
 * Where each node is drawn toward: the root at the middle; the domains evenly around it, a balanced star; in the
 * mind map every area on the next ring inside its domain's share of the circle, and every part on the outer ring
 * inside its area's share. In the organic layout each area holds its own place in its domain's share (a large
 * domain's in two staggered rows), and parts are left
 * to the other forces.
 */
export function orbitTargets(nodes: readonly ViewNode[], layout: Layout): Map<string, Target> {
  const out = new Map<string, Target>()
  const mind = layout === 'mind'
  const domains = nodes.filter((n) => n.level === 'module')
  const at = (angle: number, r: number) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
  for (const n of nodes) if (n.level === 'root') out.set(n.id, { x: 0, y: 0, pull: 0.3 })
  const share = (Math.PI * 2) / Math.max(1, domains.length)
  // each ring grows with what it holds, so its nodes and their names have room side by side
  const areaCount = nodes.filter((n) => n.level === 'cluster').length
  const partCount = nodes.filter((n) => n.level === 'part').length
  const ring: { module: number; cluster: number; part: number } = {
    module: RINGS.module,
    // the fullest domain's areas must fit side by side in its share of the circle
    cluster: Math.max(
      RINGS.cluster,
      (areaCount * 110) / (2 * Math.PI),
      ...domains.map((d) => {
        const own = nodes.filter((n) => n.level === 'cluster' && n.module === d.module).length
        const width = ((Math.PI * 2) / Math.max(1, domains.length)) * 0.85
        // the mind map sets every area on one ring; the organic layout in two rows, a row's areas a name apart
        return mind ? (own * 95) / width : (Math.ceil(own / 2) * 100) / width
      }),
    ),
    part: Math.max(RINGS.part, (partCount * 46) / (2 * Math.PI)),
  }
  ring.module = mind ? Math.max(RINGS.module, ring.cluster * 0.45) : RINGS.module
  ring.part = Math.max(ring.part, ring.cluster + 220)
  domains.forEach((domain, i) => {
    const angle = -Math.PI / 2 + i * share
    out.set(domain.id, { ...at(angle, ring.module), pull: mind ? 0.3 : 0.25 })
    const areas = nodes.filter((n) => n.level === 'cluster' && n.module === domain.module)
    const width = share * 0.85
    areas.forEach((area, j) => {
      const a = angle - width / 2 + (width * (j + 0.5)) / areas.length
      // organic: each area holds its own place in its domain's share, a large domain's in two staggered rows
      const row = !mind && areas.length > 6 && j % 2 === 1 ? ORGANIC_ROW : 0
      out.set(area.id, { ...at(a, ring.cluster + row), pull: mind ? 0.3 : 0.2 })
      if (!mind) return
      const parts = nodes.filter((n) => n.level === 'part' && n.cluster === area.cluster)
      const sub = width / Math.max(1, areas.length)
      parts.forEach((part, k) => {
        const p = a - sub / 2 + (sub * (k + 0.5)) / parts.length
        out.set(part.id, { ...at(p, ring.part + (k % 3) * 26), pull: 0.2 })
      })
    })
  })
  return out
}

/**
 * The force that draws each node toward its target (`orbitTargets`), worked out again when the nodes change. The
 * pulls stay at 0.3 or under: a stronger spring overshoots and the layout ends off its places.
 */
export function orbitForce(layout: Layout) {
  let nodes: Moving[] = []
  let targets = new Map<string, Target>()
  const force = (alpha: number) => {
    for (const node of nodes) {
      const t = targets.get(node.id)
      // a pinned node (fx set; the library writes null when it is not) stays where it is
      if (!t || node.x === undefined || (node.fx !== undefined && node.fx !== null)) continue
      if (layout === 'mind') {
        // the mind map holds each node firmly on its ring: most of its other motion is damped away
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
