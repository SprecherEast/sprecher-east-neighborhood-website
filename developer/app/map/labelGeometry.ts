import type { ViewNode } from './view'

/** Each node's parent in the drill-down as drawn: a domain's is the root, an area's its domain, a part's its area. */
export function parents(nodes: readonly ViewNode[]) {
  const root = nodes.find((n) => n.level === 'root')
  const domains = new Map(nodes.filter((n) => n.level === 'module').map((n) => [n.module, n]))
  const areas = new Map(nodes.filter((n) => n.level === 'cluster').map((n) => [n.cluster, n]))
  return (node: ViewNode): ViewNode | undefined =>
    node.level === 'module'
      ? root
      : node.level === 'cluster'
        ? domains.get(node.module)
        : node.level === 'part'
          ? areas.get(node.cluster)
          : undefined
}

/** The angle pointing from `parent` through `node`, or none for the root or a node on top of its parent. */
export function awayFrom(node: ViewNode, parent: ViewNode | undefined): number | undefined {
  if (!parent || parent.x === undefined || node.x === undefined) return undefined
  const dx = node.x - parent.x
  const dy = (node.y ?? 0) - (parent.y ?? 0)
  return Math.hypot(dx, dy) < 1 ? undefined : Math.atan2(dy, dx)
}

/**
 * Where a name runs along its node's spoke from the root (at the middle): from just outside the node, `gap` off,
 * outward; on the left half turned the other way up and aligned to its end, so it never reads upside down.
 */
export function radialLabel(
  node: { x?: number; y?: number; radius: number },
  gap: number,
): { x: number; y: number; angle: number; align: 'left' | 'right' } {
  const x = node.x ?? 0
  const y = node.y ?? 0
  const t = Math.atan2(y, x)
  const d = node.radius + gap
  const left = Math.cos(t) < -1e-9
  return {
    x: x + Math.cos(t) * d,
    y: y + Math.sin(t) * d,
    angle: left ? t - Math.PI * Math.sign(t || 1) : t,
    align: left ? 'right' : 'left',
  }
}
