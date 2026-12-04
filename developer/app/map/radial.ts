import { parentId } from './carry'
import { isDataKind, RADIAL_FROM, RADIAL_TO, ringsOf } from './spec'
import type { ViewNode } from './view'

const DEPTH = { root: 0, module: 1, cluster: 2, part: 3 } as const

/** A table or an endpoint floats free in the radial layout; every other node has a place on its ring. */
export const isFree = (n: ViewNode) => n.level === 'part' && isDataKind(n.kind)

/**
 * The radial layout's places: the leaf count of a node is the sum of its drawn children's, or 1; the centre's
 * children share the angle range from `RADIAL_FROM` to `RADIAL_TO` in proportion to their leaves, in order, each at
 * the middle of its span on the ring of its depth (`ringsOf`), and its own children share that span the same way.
 */
export function radialTargets(nodes: readonly ViewNode[]): Map<string, { x: number; y: number }> {
  const kids = new Map<string, ViewNode[]>()
  for (const n of nodes) {
    const up = parentId(n)
    if (up === null || isFree(n)) continue
    kids.set(up, [...(kids.get(up) ?? []), n])
  }
  const leaves = new Map<string, number>()
  const count = (n: ViewNode): number => {
    const own = kids.get(n.id) ?? []
    const total = own.length === 0 ? 1 : own.reduce((sum, k) => sum + count(k), 0)
    leaves.set(n.id, total)
    return total
  }
  const root = nodes.find((n) => n.level === 'root')
  const out = new Map<string, { x: number; y: number }>()
  if (!root) return out
  const total = count(root)
  const rings = ringsOf(total)
  const place = (n: ViewNode, from: number, to: number) => {
    const mid = (from + to) / 2
    const r = rings[DEPTH[n.level]]
    out.set(n.id, { x: Math.cos(mid) * r, y: Math.sin(mid) * r })
    let at = from
    for (const k of kids.get(n.id) ?? []) {
      const span = ((to - from) * (leaves.get(k.id) ?? 1)) / (leaves.get(n.id) ?? 1)
      place(k, at, at + span)
      at += span
    }
  }
  out.set(root.id, { x: 0, y: 0 })
  let at = RADIAL_FROM
  for (const k of kids.get(root.id) ?? []) {
    const span = ((RADIAL_TO - RADIAL_FROM) * (leaves.get(k.id) ?? 1)) / total
    place(k, at, at + span)
    at += span
  }
  return out
}
