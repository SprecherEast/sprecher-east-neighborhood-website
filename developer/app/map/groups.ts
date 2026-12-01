import { kindByKey } from './kinds'
import type { ViewNode } from './view'

/** A group of parts inside an open area, as drawn: its name, its parts, its middle and how far it reaches. */
export type GroupInfo = {
  key: string
  cluster: string
  /** Its hub's name (the branch that heads it), else the name of the kind its parts share */
  text: string
  size: number
  x: number
  y: number
  /** From the middle to the far edge of its farthest part */
  reach: number
}

/**
 * The groups worth naming in each open area: every group of two parts or more, in an area that has more than one,
 * named after its hub or, for parts gathered by kind, after their kind. Positions are those of the moment.
 */
export function groupsOf(nodes: readonly ViewNode[]): GroupInfo[] {
  const byArea = new Map<string, Map<string, ViewNode[]>>()
  for (const node of nodes) {
    if (node.part < 0 || node.x === undefined || node.y === undefined) continue
    const area = byArea.get(node.cluster) ?? new Map<string, ViewNode[]>()
    byArea.set(node.cluster, area)
    const members = area.get(node.group)
    if (members) members.push(node)
    else area.set(node.group, [node])
  }
  const out: GroupInfo[] = []
  for (const [cluster, groups] of byArea) {
    if (groups.size < 2) continue
    for (const [key, members] of groups) {
      if (members.length < 2) continue
      const x = members.reduce((sum, n) => sum + (n.x ?? 0), 0) / members.length
      const y = members.reduce((sum, n) => sum + (n.y ?? 0), 0) / members.length
      let reach = 0
      for (const n of members)
        reach = Math.max(reach, Math.hypot((n.x ?? 0) - x, (n.y ?? 0) - y) + n.radius)
      const hub = members.find((n) => n.hub)
      const text = hub ? hub.label : kindByKey(members[0].kind).label
      out.push({ key, cluster, text, size: members.length, x, y, reach })
    }
  }
  return out
}

type Circle = { x: number; y: number; r: number }

/**
 * Where each group of an open area settles, around the area's middle: circles of the given radii, the largest at
 * the middle and each next one at the nearest free place on a spiral around it, `gap` apart, so the groups stand
 * apart and read as groups. The result is centred on the middle of all the circles.
 */
export function packGroups(radii: readonly number[], gap: number): { x: number; y: number }[] {
  const order = radii.map((r, i) => ({ r, i })).sort((a, b) => b.r - a.r)
  const placed: (Circle & { i: number })[] = []
  for (const { r, i } of order) {
    if (placed.length === 0) {
      placed.push({ x: 0, y: 0, r, i })
      continue
    }
    const free = (x: number, y: number) =>
      placed.every((c) => Math.hypot(c.x - x, c.y - y) >= c.r + r + gap)
    let spot: Circle | null = null
    // the spiral grows a little each step, so the first free place found is about the nearest
    for (let step = 0; !spot; step++) {
      const angle = step * 0.5
      const d = placed[0].r + r + gap + step * 1.5
      const x = Math.cos(angle) * d
      const y = Math.sin(angle) * d
      if (free(x, y)) spot = { x, y, r }
    }
    placed.push({ ...spot, i })
  }
  const lo = { x: Infinity, y: Infinity }
  const hi = { x: -Infinity, y: -Infinity }
  for (const c of placed) {
    lo.x = Math.min(lo.x, c.x - c.r)
    lo.y = Math.min(lo.y, c.y - c.r)
    hi.x = Math.max(hi.x, c.x + c.r)
    hi.y = Math.max(hi.y, c.y + c.r)
  }
  const mid = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2 }
  const out = radii.map(() => ({ x: 0, y: 0 }))
  for (const c of placed) out[c.i] = { x: c.x - mid.x, y: c.y - mid.y }
  return out
}

/** How far round its hub an open area's groups may reach from straight out, each way: the side toward the root stays free. */
export const FAN_REACH = (2 * Math.PI) / 3

/**
 * Where each group of an open area settles round its hub, as offsets from the hub facing straight out (+x): the
 * centres on one ring, as close to the hub as lets every group keep `gap` from the hub (of radius `hub`) and from
 * its neighbours, the largest straight out and the next ones alternately to either side, none further round than
 * `FAN_REACH`, so the area opens like a fan into the free room away from the root.
 */
export function fanGroups(
  radii: readonly number[],
  gap: number,
  hub: number,
): { x: number; y: number }[] {
  const order = radii.map((r, i) => ({ r, i })).sort((a, b) => b.r - a.r)
  const out = radii.map(() => ({ x: 0, y: 0 }))
  if (order.length === 0) return out
  let ring = hub + gap + order[0].r
  for (let tries = 0; tries < 200; tries++, ring *= 1.04) {
    // the angle each group takes on the ring, with half the gap at either side
    const width = (r: number) => 2 * Math.asin(Math.min(1, (r + gap / 2) / ring))
    const angles: number[] = []
    let right = width(order[0].r) / 2
    let left = -right
    angles.push(0)
    for (let k = 1; k < order.length; k++) {
      const w = width(order[k].r)
      if (k % 2 === 1) {
        angles.push(right + w / 2)
        right += w
      } else {
        angles.push(left - w / 2)
        left -= w
      }
    }
    if (angles.some((a) => Math.abs(a) > FAN_REACH) || right - left > 2 * Math.PI) continue
    order.forEach(({ i }, k) => {
      out[i] = { x: Math.cos(angles[k]) * ring, y: Math.sin(angles[k]) * ring }
    })
    return out
  }
  return out
}
