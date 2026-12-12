import {
  distanceToBox,
  leaderCrosses,
  leaderDistance,
  leaderLength,
  leaderPlacements,
  leadersCross,
  leaderTo,
  type Bounds,
  type Leader,
  type Oriented,
} from './labelPlace'
import type { PlacedLabel } from './labelPlacing'
import { badgeCentre } from './nodeSpec'
import type { ViewNode } from './view'

/**
 * The last resort of the name placing (`placeLabels` in `labelPlacing.ts`): where a name that must show stands when
 * no place by its node is free, with a leader line from the node, and how a whole placing is scored, so a try that
 * needs fewer and shorter leader lines wins.
 */

/** How far a name's box is from a node's edge: 0 where they touch or overlap. */
export const edgeGap = (box: Oriented, n: ViewNode) =>
  Math.max(0, distanceToBox(box, n.x ?? 0, n.y ?? 0) - n.radius)

/**
 * Whether the name of the centre or a domain is read as its own node's: every other of them is at least `clear` from
 * it, and no nearer to it than its own node.
 */
export function nearestOwn(
  box: Oriented,
  node: ViewNode,
  hubs: readonly ViewNode[],
  clear: number,
) {
  const own = edgeGap(box, node)
  return hubs.every((hub) => hub === node || edgeGap(box, hub) > Math.max(clear, own))
}

/** How many rings out from its node a name that must show may stand, with a leader line to it (`leaderPlacements`). */
export const LEADER_RINGS = 10

/** The longest leader line a name inside an open node gets, on screen, in CSS pixels. */
export const MAX_LEADER_PX = 160

/** A count badge: a disc in world units. */
type Disc = { x: number; y: number; r: number }

/** A name's text set on one line or stacked, and the box it needs, in world units. */
export type Variant = { lines: string[]; w: number; h: number }

/** What a name set away from its node must keep clear of (`standAway`). */
type AwayInput = {
  node: ViewNode
  variants: Variant[]
  k: number
  /** The free room less its margin */
  inner: Bounds | undefined
  /** Whether a box is free of the room's edge, the names and leader lines set, and the badges it keeps off */
  free: (spot: Oriented) => boolean
  /** The nodes the name must still stand nearer its own node than (the centre and the groups for a group's name) */
  rivals: readonly ViewNode[]
  /** The nodes no name may cover and every leader line keeps `clearance` from: the centre, the groups, the areas */
  owners: readonly ViewNode[]
  badges: readonly Disc[]
  placed: readonly PlacedLabel[]
  leaders: readonly Leader[]
  clearance: number
}

/**
 * The nodes a name set away must still stand nearer its own node than: the centre and the groups for the centre's or
 * a group's name; for any other (an open group's child), every area's node too, as an area's name by its node keeps.
 */
export const rivalsOf = (
  node: ViewNode,
  hubs: readonly ViewNode[],
  owners: readonly ViewNode[],
): readonly ViewNode[] => (node.level === 'root' || node.level === 'module' ? hubs : owners)

/**
 * How far past a node's edge a leader line keeps: `clearance` from the centre and a group, whose lines it could be
 * read as joining, half of it from an area's smaller node.
 */
const reach = (o: ViewNode, clearance: number) =>
  o.level === 'cluster' ? clearance / 2 : clearance

/**
 * The nearest place for a name that must show and has no place by its node (`mustShow`): level, anywhere in the free
 * room (`leaderPlacements`), still nearer its own node than any rival node (`nearestOwn`, the leader line standing for the clearance), covering no node, with a
 * leader line from its node that keeps `clearance` from every other node (half of it from an area's, `reach`) and count badge and crosses no name and
 * no other leader line. Undefined where none is free.
 */
export function standAway(
  a: AwayInput,
): { v: Variant; spot: Oriented; leader: Leader } | undefined {
  const { node, k, clearance } = a
  const others = a.owners.filter((o) => o !== node)
  // the line starts at its own node, beside its own count: every other badge and node disc it keeps clear of
  const mine = badgeCentre(node.x ?? 0, node.y ?? 0, node.radius)
  const at = (b: Disc, x: number, y: number) => Math.hypot(b.x - x, b.y - y) <= 1e-9
  const badges = a.badges.filter((b) => !at(b, mine.x, mine.y) && !at(b, node.x ?? 0, node.y ?? 0))
  return a.variants
    .flatMap((v) =>
      leaderPlacements(node, { w: v.w, h: v.h, k }, { room: a.inner, rings: LEADER_RINGS }).map(
        (spot) => ({ v, spot }),
      ),
    )
    .sort((x, y) => edgeGap(x.spot, node) - edgeGap(y.spot, node))
    .map(({ v, spot }) => ({ v, spot, leader: leaderTo(node, spot) }))
    .find(
      ({ spot, leader }) =>
        // a name inside an open node stays near it; one that cannot is left out
        (node.level === 'module' ||
          node.id.startsWith('f:') ||
          leaderLength(leader) * k <= MAX_LEADER_PX) &&
        a.free(spot) &&
        nearestOwn(spot, node, a.rivals, 0) &&
        a.owners.every((o) => edgeGap(spot, o) > 0) &&
        others.every(
          (o) => leaderDistance(leader, o.x ?? 0, o.y ?? 0) > o.radius + reach(o, clearance),
        ) &&
        badges.every((b) => leaderDistance(leader, b.x, b.y) > b.r + clearance) &&
        !a.placed.some((other) => leaderCrosses(leader, other.box)) &&
        !a.leaders.some((line) => leadersCross(line, leader)),
    )
}

/**
 * How good a placing is, worst first: the names that must show left out, then the names set away with a leader
 * line, then the leader lines' total length. A lower score is better (`better`).
 */
export function scoreOf(list: readonly PlacedLabel[], keys: number): [number, number, number] {
  const lines = list.filter((l) => l.leader)
  return [
    keys,
    lines.length,
    lines.reduce((sum, l) => sum + (l.leader ? leaderLength(l.leader) : 0), 0),
  ]
}

export const better = (a: [number, number, number], b: [number, number, number]) =>
  a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2]

/**
 * The best of a few tries at placing every name (`place`, in `order`): after each try, the names that must show
 * (`keys`) that it left out or set away with a leader line go first in the next, the earliest first, `retries` times
 * at most; the try with the best score (`scoreOf`) is kept.
 */
export function bestTry(
  place: (inOrder: readonly ViewNode[]) => PlacedLabel[],
  order: readonly ViewNode[],
  keys: readonly ViewNode[],
  retries: number,
): PlacedLabel[] {
  const score = (list: PlacedLabel[]) => {
    const named = new Set(list.map((l) => l.node.id))
    return scoreOf(list, keys.filter((n) => !named.has(n.id)).length)
  }
  let best = place(order)
  let bestScore = score(best)
  let last = best
  const first: ViewNode[] = []
  for (let round = 0; round < retries; round++) {
    const clean = new Set(last.filter((l) => !l.leader).map((l) => l.node.id))
    const left = keys.filter((n) => !clean.has(n.id) && !first.includes(n))
    if (left.length === 0) break
    first.push(...left)
    last = place([...first, ...order.filter((n) => !first.includes(n))])
    const now = score(last)
    if (better(now, bestScore)) [best, bestScore] = [last, now]
  }
  return best
}
