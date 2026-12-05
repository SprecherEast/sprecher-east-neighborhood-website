import { anchorOf, DOMAIN_SPAWN } from './spec'
import { clusterId, moduleId, ROOT_ID, type ViewNode } from './view'

/**
 * The node a node was opened from: an area's part from the area (or from the domain, where the map folds the area
 * away), an area from its domain, a domain from the root.
 */
export function parentId(node: ViewNode): string | null {
  if (node.level === 'part') return node.parent ?? clusterId(node.cluster)
  if (node.level === 'cluster') return moduleId(node.module)
  if (node.level === 'module') return ROOT_ID
  return null
}

/** A new node starts this far (least, most) from its spawn point, at a random angle. */
export const SPAWN_OFFSET = [10, 35] as const

/**
 * Carries positions over from the nodes drawn before, so the map does not jump when it changes: a node seen
 * before keeps its place and pin. A node that has just appeared starts, as the agreed spec has it: a domain near
 * its anchor's direction at `DOMAIN_SPAWN`, a part whose parent is drawn at its parent, any other at the mean of
 * the drawn nodes its lines join (the middle when there are none); each then `SPAWN_OFFSET` away at a random angle.
 */
export function carryPositions(
  previous: ReadonlyMap<string, ViewNode>,
  next: ViewNode[],
  links: readonly { source: unknown; target: unknown }[] = [],
  random: () => number = Math.random,
): void {
  const domains = next.filter((n) => n.level === 'module')
  const placed = new Map<string, ViewNode>()
  for (const node of next) {
    const before = previous.get(node.id)
    if (before?.x !== undefined) {
      Object.assign(node, { x: before.x, y: before.y, z: before.z })
      Object.assign(node, { fx: before.fx, fy: before.fy, fz: before.fz })
      placed.set(node.id, node)
    }
  }
  const idOf = (end: unknown) => (typeof end === 'string' ? end : (end as ViewNode).id)
  for (const node of next) {
    if (placed.has(node.id)) continue
    const up = placed.get(parentId(node) ?? '') ?? previous.get(parentId(node) ?? '')
    let at = { x: 0, y: 0, z: 0 }
    if (node.level === 'module') {
      const home = anchorOf(domains.indexOf(node), domains.length)
      at = { x: Math.cos(home.angle) * DOMAIN_SPAWN, y: Math.sin(home.angle) * DOMAIN_SPAWN, z: 0 }
    } else if (up) at = { x: up.x ?? 0, y: up.y ?? 0, z: up.z ?? 0 }
    else {
      const near = links
        .flatMap((l) => {
          const [a, b] = [idOf(l.source), idOf(l.target)]
          return a === node.id ? [b] : b === node.id ? [a] : []
        })
        .map((id) => placed.get(id))
        .filter((n): n is ViewNode => n !== undefined)
      if (near.length > 0)
        at = {
          x: near.reduce((sum, n) => sum + (n.x ?? 0), 0) / near.length,
          y: near.reduce((sum, n) => sum + (n.y ?? 0), 0) / near.length,
          z: 0,
        }
    }
    const angle = random() * 2 * Math.PI
    const away = SPAWN_OFFSET[0] + random() * (SPAWN_OFFSET[1] - SPAWN_OFFSET[0])
    node.x = at.x + Math.cos(angle) * away
    node.y = at.y + Math.sin(angle) * away
    node.z = at.z
    placed.set(node.id, node)
  }
}
