import { parentId } from './carry'
import { isPinned } from './pins'
import { DRAG_CARRY } from './spec'
import type { ViewNode } from './view'

/** Whether `node` hangs under `top` in the drill-down. */
function under(node: ViewNode, top: string, byId: ReadonlyMap<string, ViewNode>): boolean {
  for (let up = parentId(node); up !== null; up = parentId(byId.get(up) ?? node)) {
    if (up === top) return true
    if (!byId.has(up)) return false
  }
  return false
}

/** A dragged part brings every part under it that is not pinned along, by `DRAG_CARRY` of the same step. */
export function carryDescendants(
  dragged: ViewNode,
  nodes: readonly ViewNode[],
  step: { x: number; y: number },
) {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const n of nodes) {
    if (n === dragged || isPinned(n) || !under(n, dragged.id, byId)) continue
    n.x = (n.x ?? 0) + step.x * DRAG_CARRY
    n.y = (n.y ?? 0) + step.y * DRAG_CARRY
  }
}
