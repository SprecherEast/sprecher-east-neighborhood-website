import {
  labelOpacity,
  labelOrder,
  labelShown,
  labelSizeWorld,
  labelText,
  stackedLines,
} from './labelSpec'
import {
  badgeHits,
  distanceToBox,
  insideRoom,
  obbOverlaps,
  placements,
  type Bounds,
  type Oriented,
} from './labelPlace'
import { badgeCentre, badgeRadius } from './nodeSpec'
import type { Look } from './paint2d'
import type { ViewNode } from './view'

/** What the names need from the moment: how strong and how grown each node is, and how many lines touch it. */
export type LabelInput = {
  dim: (id: string) => number
  ap: (id: string) => number
  degree: (id: string) => number
  /** Where a node's parent is, so a name can be set along the line from it */
  parentOf?: (id: string) => { x?: number; y?: number } | undefined
  /**
   * The part of the drawing nothing floats over, in world units (`Look.room` turned by the camera): a name is set
   * only where it lies wholly inside, never under a panel or past the screen's edge
   */
  room?: Bounds
}

/** How far a name's box is from a node's edge: 0 where they touch or overlap. */
const edgeGap = (box: Oriented, n: ViewNode) =>
  Math.max(0, distanceToBox(box, n.x ?? 0, n.y ?? 0) - n.radius)

/**
 * Whether the name of the centre or a domain is read as its own node's: every other of them is at least `clear` from
 * it, and no nearer to it than its own node.
 */
function nearestOwn(box: Oriented, node: ViewNode, hubs: readonly ViewNode[], clear: number) {
  const own = edgeGap(box, node)
  return hubs.every((hub) => hub === node || edgeGap(box, hub) > Math.max(clear, own))
}

/**
 * The least room between two names, as shares of the size of the name being placed: an em along its line, so two
 * names on one line never read as one, and a quarter of an em above and below, so two lines never read as one name.
 */
export const NAME_GAP = { along: 1, across: 0.25 }

/** A name's box grown by the least room it keeps from the names already set (`NAME_GAP`). */
const withGap = (box: Oriented, size: number): Oriented => ({
  ...box,
  w: box.w + 2 * NAME_GAP.along * size,
  h: box.h + 2 * NAME_GAP.across * size,
})

/** The least room between a name and the edge of the free room (the screen, a panel), in CSS pixels. */
export const EDGE_MARGIN = 4

/** Whether a node's centre lies in the room. */
const nodeInRoom = (n: ViewNode, room: Bounds) =>
  (n.x ?? 0) >= room.x0 && (n.x ?? 0) <= room.x1 && (n.y ?? 0) >= room.y0 && (n.y ?? 0) <= room.y1

/** How many places further out along its line a domain's name may stand, a name's height apart. */
const FURTHER_OUT = 4

/** How many more tries the placing makes when a domain's name is left out. */
const HUB_RETRIES = 3

/** The centre and the domains: the nodes whose names always show. */
const isHub = (n: ViewNode) => n.level === 'root' || n.level === 'module'

/** How far any name keeps from the centre and the domains other than its own node, in CSS pixels. */
export const HUB_CLEARANCE = 8

/**
 * One name set on the map: its text, the lines it is drawn on (one, or two where a long name of the centre or a
 * domain is stacked), the box it fills (turned if it is tilted) and how strong it is drawn.
 */
export type PlacedLabel = {
  node: ViewNode
  text: string
  lines: string[]
  box: Oriented
  opacity: number
}

/**
 * The places a name may go, best first: on one line under its node or along its line, then stacked there, then on
 * one line anywhere else `placements` offers, then stacked there; so a name is stacked only where one line has no
 * room near its node. A hub's name tries every level place before a tilted one.
 */
function spotsFor(
  node: ViewNode,
  variants: { lines: string[]; w: number; h: number }[],
  k: number,
  parent: { x?: number; y?: number } | undefined,
) {
  const lists = variants.map((v) => ({
    v,
    // the centre's and the domains' names may also stand further out along their line, past their areas
    spots: placements(node, { w: v.w, h: v.h, k }, parent, isHub(node) ? FURTHER_OUT : 0),
  }))
  // the first choices are the place under the node and the one along its line (`placements`)
  const lead = parent?.x !== undefined && parent.y !== undefined ? 2 : 1
  const pairs = (from: number, to?: number) =>
    lists.flatMap((l) => l.spots.slice(from, to).map((spot) => [l.v, spot] as const))
  const ranked = [...pairs(0, lead), ...pairs(lead)]
  // the centre's and a group's name: every level place, one line or stacked, before any tilted one, so a long name
  // stacks rather than run on a diagonal
  return isHub(node)
    ? [...ranked.filter(([, s]) => s.angle === 0), ...ranked.filter(([, s]) => s.angle !== 0)]
    : ranked
}

/**
 * Where each name goes, in order of importance (`labelOrder`): shown by its zoom rules (`labelShown`), flat under
 * its node when that is free, else the first of its other places (`placements`: along its line from its parent, or
 * tilted by up to 45 degrees, above, beside) that crosses no name already set and no count badge, lies inside the
 * free room (`LabelInput.room`) and keeps `HUB_CLEARANCE` from the centre and every other domain. The centre's and
 * the domains' names may cover an area's count, may be stacked (`spotsFor`) or stand further out along their line,
 * and must be nearer their own node than any other of them (`nearestOwn`). A name with no such place is left out,
 * the centre's and the domains' too: no name ever sits on another, on a domain's badge, under a panel, past the
 * screen's edge or against another domain's node.
 */
export function placeLabels(
  nodes: readonly ViewNode[],
  k: number,
  look: Look,
  input: LabelInput,
  measure: (node: ViewNode, size: number, text: string) => number,
): PlacedLabel[] {
  const { focus, selected, hovered } = look
  const drawn = nodes.filter((n) => n.x !== undefined && n.y !== undefined)
  const order = labelOrder(drawn, {
    selected,
    hovered: hovered ?? null,
    focus: focus?.nodes ?? null,
    degree: input.degree,
  })
  const badgeOf = (n: ViewNode) => ({
    ...badgeCentre(n.x ?? 0, n.y ?? 0, n.radius),
    r: badgeRadius(k),
  })
  const badges = drawn.filter((n) => n.collapsed && n.level !== 'part').map(badgeOf)
  // the centre's and the domains' names outrank an area's count: they keep clear of the domains' badges only
  const hubBadges = drawn.filter((n) => n.collapsed && n.level === 'module').map(badgeOf)
  const hubs = drawn.filter(isHub)
  // an area's name is read as its own: no other area's node and no hub nearer to it
  const owners = drawn.filter((n) => isHub(n) || n.level === 'cluster')
  // the room less a margin at its edges, so no name runs against the screen or a panel
  const margin = EDGE_MARGIN / k
  const inner = input.room && {
    x0: input.room.x0 + margin,
    y0: input.room.y0 + margin,
    x1: input.room.x1 - margin,
    y1: input.room.y1 - margin,
  }
  const placeAll = (inOrder: readonly ViewNode[]) => {
    const placed: PlacedLabel[] = []
    for (const node of inOrder) {
      const standing = {
        selected: node.id === selected,
        hovered: node.id === hovered,
        inFocus: focus?.nodes.has(node.id) ?? false,
      }
      if (!labelShown(node, k, standing)) continue
      // a node out of the room (under a panel, past the screen's edge) names nothing: a name there reads as another's
      if (input.room && !nodeInRoom(node, input.room)) continue
      const opacity = labelOpacity(input.dim(node.id), input.ap(node.id))
      if (opacity <= 0) continue
      const size = labelSizeWorld(node, k)
      const text = labelText(node.label, standing.selected || standing.hovered)
      const stacked = stackedLines(node, text)
      const variants = (stacked ? [[text], stacked] : [[text]]).map((lines) => ({
        lines,
        w: Math.max(...lines.map((line) => measure(node, size, line))) + 3 / k,
        h: size * 1.2 * lines.length,
      }))
      const found = spotsFor(node, variants, k, input.parentOf?.(node.id)).find(
        ([, spot]) =>
          // the centre's name stays level: it is the one name a reader looks for at once
          (node.level !== 'root' || spot.angle === 0) &&
          (!inner || insideRoom(spot, inner)) &&
          !placed.some((other) => obbOverlaps(withGap(spot, size), other.box)) &&
          !(isHub(node) ? hubBadges : badges).some((badge) => badgeHits(spot, badge)) &&
          (isHub(node)
            ? nearestOwn(spot, node, hubs, HUB_CLEARANCE / k)
            : node.level === 'cluster'
              ? nearestOwn(spot, node, owners, HUB_CLEARANCE / k)
              : hubs.every((hub) => edgeGap(spot, hub) >= HUB_CLEARANCE / k)),
      )
      if (found) placed.push({ node, text, lines: found[0].lines, box: found[1], opacity })
    }
    return placed
  }
  // a domain on screen whose name the names placed before it left out goes first in the next try, a few times at most
  const room = input.room
  const onScreen = (n: ViewNode) => !room || nodeInRoom(n, room)
  const domainsIn = (list: PlacedLabel[]) => list.filter((l) => l.node.level === 'module').length
  let best = placeAll(order)
  let last = best
  const first: ViewNode[] = []
  for (let round = 0; round < HUB_RETRIES; round++) {
    const named = new Set(last.map((l) => l.node.id))
    const left = order.filter(
      (n) =>
        n.level === 'module' &&
        !named.has(n.id) &&
        !first.includes(n) &&
        onScreen(n) &&
        input.ap(n.id) >= 0.3,
    )
    if (left.length === 0) break
    // the names left out so far go first, the earliest left out first
    first.push(...left)
    last = placeAll([...first, ...order.filter((n) => !first.includes(n))])
    if (domainsIn(last) > domainsIn(best)) best = last
  }
  return best
}
