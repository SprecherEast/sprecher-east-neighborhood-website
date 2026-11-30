import type { ViewNode } from './view'

type Moving = ViewNode & { vx?: number; vy?: number }

/** How far out each level sits from the root: the domains, the areas, the parts. */
export const RINGS = { module: 190, cluster: 400, part: 620 } as const

/** The layout's shape: organic (a star of domains, the rest free) or a mind map (every level on its ring). */
export type Layout = 'organic' | 'mind'

type Target = { x: number; y: number; pull: number }

/**
 * Where each node is drawn toward: the root at the middle; the domains evenly around it, a balanced star; in the
 * mind map every area on the next ring inside its domain's share of the circle, and every part on the outer ring
 * inside its area's share. In the organic layout an area only leans toward its domain's side, and parts are left
 * to the other forces.
 */
export function orbitTargets(nodes: readonly ViewNode[], layout: Layout): Map<string, Target> {
  const out = new Map<string, Target>()
  const mind = layout === 'mind'
  const domains = nodes.filter((n) => n.level === 'module')
  const at = (angle: number, r: number) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
  for (const n of nodes) if (n.level === 'root') out.set(n.id, { x: 0, y: 0, pull: 1 })
  const share = (Math.PI * 2) / Math.max(1, domains.length)
  domains.forEach((domain, i) => {
    const angle = -Math.PI / 2 + i * share
    out.set(domain.id, { ...at(angle, RINGS.module), pull: mind ? 0.8 : 0.6 })
    const areas = nodes.filter((n) => n.level === 'cluster' && n.module === domain.module)
    const width = share * 0.85
    areas.forEach((area, j) => {
      const a = angle - width / 2 + (width * (j + 0.5)) / areas.length
      out.set(area.id, {
        ...at(mind ? a : angle + (a - angle) * 0.6, RINGS.cluster),
        pull: mind ? 0.45 : 0.04,
      })
      if (!mind) return
      const parts = nodes.filter((n) => n.level === 'part' && n.cluster === area.cluster)
      const sub = width / Math.max(1, areas.length)
      parts.forEach((part, k) => {
        const p = a - sub / 2 + (sub * (k + 0.5)) / parts.length
        out.set(part.id, { ...at(p, RINGS.part + (k % 3) * 26), pull: 0.5 })
      })
    })
  })
  return out
}

/** The force that draws each node toward its target (`orbitTargets`), worked out again when the nodes change. */
export function orbitForce(layout: Layout) {
  let nodes: Moving[] = []
  let targets = new Map<string, Target>()
  const force = (alpha: number) => {
    for (const node of nodes) {
      const t = targets.get(node.id)
      // a pinned node (fx set; the library writes null when it is not) stays where it is
      if (!t || node.x === undefined || (node.fx !== undefined && node.fx !== null)) continue
      node.vx = (node.vx ?? 0) + (t.x - node.x) * t.pull * alpha
      node.vy = (node.vy ?? 0) + (t.y - (node.y ?? 0)) * t.pull * alpha
    }
  }
  force.initialize = (all: Moving[]) => {
    nodes = all
    targets = orbitTargets(all, layout)
  }
  return force
}
