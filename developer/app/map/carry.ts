import { clusterId, moduleId, ROOT_ID, type ViewNode } from './view'

/** The node a node was opened from: an area's part from the area, an area from its domain, a domain from the root. */
export function parentId(node: ViewNode): string | null {
  if (node.level === 'part') return clusterId(node.cluster)
  if (node.level === 'cluster') return moduleId(node.module)
  if (node.level === 'module') return ROOT_ID
  return null
}

/**
 * Carries positions over from the nodes drawn before, so the map does not jump when it changes: a node seen
 * before keeps its place and pin; a node that has just appeared starts a little around the node it was opened
 * from, so what opens unfolds in place.
 */
export function carryPositions(previous: ReadonlyMap<string, ViewNode>, next: ViewNode[]): void {
  next.forEach((node, i) => {
    const before = previous.get(node.id)
    if (before?.x !== undefined) {
      Object.assign(node, { x: before.x, y: before.y, z: before.z })
      Object.assign(node, { fx: before.fx, fy: before.fy, fz: before.fz })
      return
    }
    const parent = previous.get(parentId(node) ?? '')
    if (parent?.x === undefined) return
    const angle = i * 2.399963 // the golden angle spreads the new nodes evenly around the spot
    const spread = parent.radius * 1.6 + node.radius
    node.x = parent.x + Math.cos(angle) * spread
    node.y = (parent.y ?? 0) + Math.sin(angle) * spread
    node.z = (parent.z ?? 0) + Math.sin(angle * 2) * spread * 0.5
  })
}
