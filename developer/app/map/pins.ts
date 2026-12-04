import type { ViewNode } from './view'

/**
 * Whether the reader has pinned a node: it is held where it is (the graph library writes `null` when it is not).
 * The root is always held at the middle by the layout, which is not a pin.
 */
export const isPinned = (node: Pick<ViewNode, 'fx' | 'fy' | 'level'>) =>
  node.level !== 'root' &&
  node.fx !== undefined &&
  node.fx !== null &&
  node.fy !== undefined &&
  node.fy !== null

/** How many of the nodes are pinned. */
export const pinnedCount = (nodes: readonly ViewNode[]) => nodes.filter(isPinned).length

/** Pins a node where it is, or lets a pinned one go; returns whether it is pinned now. */
export function togglePin(node: ViewNode): boolean {
  if (isPinned(node)) {
    node.fx = node.fy = undefined
    return false
  }
  node.fx = node.x
  node.fy = node.y
  return true
}
