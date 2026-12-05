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
  // the line starts at its own node, beside its own count: every other badge it keeps clear of
  const mine = badgeCentre(node.x ?? 0, node.y ?? 0, node.radius)
  const badges = a.badges.filter((b) => Math.hypot(b.x - mine.x, b.y - mine.y) > 1e-9)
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
