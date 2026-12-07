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
  insideRoom,
  leaderCrosses,
  obbOverlaps,
  placements,
  type Bounds,
  type Leader,
  type Oriented,
} from './labelPlace'
import { bestTry, edgeGap, nearestOwn, rivalsOf, standAway } from './labelAway'
import { badgeCentre, badgeDisc, badgeRadius, layerBadges, RING } from './nodeSpec'
import type { Look } from './paint2d'
import type { ViewNode } from './view'

/** What the names need from the moment: how strong and how grown each node is, and how many lines touch it. */
export type LabelInput = {
  dim: (id: string) => number
  ap: (id: string) => number
  degree: (id: string) => number
  /** Where a node's parent is (and which node it is), so a name can be set along the line from it */
  parentOf?: (id: string) => { id?: string; x?: number; y?: number } | undefined
  /**
   * The part of the drawing nothing floats over, in world units (`Look.room` turned by the camera): a name is set
   * only where it lies wholly inside, never under a panel or past the screen's edge
   */
  room?: Bounds
  /** More discs no name may cover: the marks on the lines to remove */
  obstacles?: readonly { x: number; y: number; r: number }[]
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

/**
 * How many more tries the placing makes when a name that must show (a domain's, an open group's child's) is left out
 * or set away from its node with a leader line.
 */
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
  /** The line from the node to its name, where the name had to stand away from it (`leaderPlacements`) */
  leader?: Leader
}

/**
 * The places a name may go, best first: on one line under its node or along its line, then stacked there, then on
 * one line anywhere else `placements` offers, then stacked there; so a name is stacked only where one line has no
 * room near its node. Only level places count: no name is ever tilted.
 */
function spotsFor(
  node: ViewNode,
  variants: { lines: string[]; w: number; h: number }[],
  k: number,
  parent: { x?: number; y?: number } | undefined,
  key: boolean,
) {
  const lists = variants.map((v) => ({
    v,
    // the names that must show (`mustShow`) may also stand further out along their line, past their areas
    spots: placements(node, { w: v.w, h: v.h, k }, parent, key ? FURTHER_OUT : 0),
  }))
  // the first choices are the place under the node and the one along its line (`placements`)
  const lead = parent?.x !== undefined && parent.y !== undefined ? 2 : 1
  const pairs = (from: number, to?: number) =>
    lists.flatMap((l) => l.spots.slice(from, to).map((spot) => [l.v, spot] as const))
  const ranked = [...pairs(0, lead), ...pairs(lead)]
  // every name stays level (the owner's rule, 2026-12-06 on #1753): a long name stacks rather than tilt
  return ranked.filter(([, s]) => s.angle === 0)
}

/**
 * Where each name goes, in order of importance (`labelOrder`): shown by its zoom rules (`labelShown`), flat under
 * its node when that is free, else the first of its other level places (`placements`: along its line from its
 * parent, above, beside) that crosses no name already set, no leader line, no count badge and no other node,
 * lies inside the free room (`LabelInput.room`) and keeps `HUB_CLEARANCE` from the centre and every other domain.
 * The centre's and the domains' names may cover an area's count, may be stacked (`spotsFor`) or stand further out
 * along their line, and must be nearer their own node than any other of them (`nearestOwn`). A domain's name and the
 * name of each child of the open node picked, and a folded group's (`mustShow`), are not left out while their node is in the room: with no place
 * by their node they stand further away with a leader line (`standAway`), and the placing is tried again with every
 * such name, left out or led to, placed first, keeping the try with the fewest left out, then the fewest leader
 * lines, then the shortest. Any other name with no place is left out, the centre's too: no name ever sits on
 * another, on a domain's badge, under a panel, past the screen's edge or against another domain's node.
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
  // a name keeps off every count badge, layer badge and other node, and, unless it must show, every line's mark
  const pills = drawn.flatMap((n) => layerBadges(n, k).map(badgeDisc))
  const nodeDiscs = drawn.map((n) => ({ x: n.x ?? 0, y: n.y ?? 0, r: n.radius }))
  const looseBadges = [...drawn.filter((n) => n.collapsed).map(badgeOf), ...pills, ...nodeDiscs]
  const badges = [...looseBadges, ...(input.obstacles ?? [])]
  // the centre's and the domains' names outrank an area's count: they keep clear of the domains' badges only
  const hubBadges = [
    ...drawn.filter((n) => n.collapsed && n.level === 'module').map(badgeOf),
    // every name keeps clear of a group's layer badge, the number the refactoring is sized by
    ...drawn.filter((n) => n.level === 'module').flatMap((n) => layerBadges(n, k).map(badgeDisc)),
  ]
  const hubs = drawn.filter(isHub)
  // an area's name is read as its own: no other area's node and no hub nearer to it
  const owners = drawn.filter((n) => isHub(n) || n.level === 'cluster')
  // the open node picked (a group, an area, a part or a folded group opened one level): what it opened is what the
  // reader came to see, so each child's name must show
  const open = drawn.find((n) => n.id === selected && n.level !== 'root' && !n.collapsed)
  // a folded group's name always shows, since it is the only way to say what it holds
  const mustShow = (n: ViewNode) =>
    n.level === 'module' ||
    n.id.startsWith('f:') ||
    (open !== undefined && input.parentOf?.(n.id)?.id === open.id)
  // the room less a margin at its edges, so no name runs against the screen or a panel
  const margin = EDGE_MARGIN / k
  const inner = input.room && {
    x0: input.room.x0 + margin,
    y0: input.room.y0 + margin,
    x1: input.room.x1 - margin,
    y1: input.room.y1 - margin,
  }
  const clearance = HUB_CLEARANCE / k
  const placeAll = (inOrder: readonly ViewNode[]) => {
    const placed: PlacedLabel[] = []
    const leaders: Leader[] = []
    // a place for a name: inside the room, clear of every name and leader line set and of the badges it must keep off
    // a name that must show may, as a last resort, cover a line's mark, never a badge or a node
    const free = (node: ViewNode, spot: Oriented, size: number, loose = false) =>
      (!inner || insideRoom(spot, inner)) &&
      !placed.some((other) => obbOverlaps(withGap(spot, size), other.box)) &&
      !leaders.some((line) => leaderCrosses(line, spot)) &&
      !(isHub(node) ? hubBadges : loose ? looseBadges : badges).some((b) => badgeHits(spot, b))
    for (const node of inOrder) {
      const standing = {
        selected: node.id === selected,
        hovered: node.id === hovered,
        inFocus: focus?.nodes.has(node.id) ?? false,
      }
      const key = mustShow(node)
      if (!key && !labelShown(node, k, standing)) continue
      // a node out of the room (under a panel, past the screen's edge) names nothing: a name there reads as another's
      if (input.room && !nodeInRoom(node, input.room)) continue
      const opacity = labelOpacity(input.dim(node.id), input.ap(node.id))
      if (opacity <= 0) continue
      const size = labelSizeWorld(node, k)
      const text = labelText(node.label, standing.selected || standing.hovered)
      const stacked = stackedLines(node, text, key)
      const variantOf = (lines: string[]) => ({
        lines,
        w: Math.max(...lines.map((line) => measure(node, size, line))) + 3 / k,
        h: size * 1.2 * lines.length,
      })
      const variants = (stacked ? [[text], stacked] : [[text]]).map(variantOf)
      // a selected or hovered area or part wears a ring outside its disc (`RING`): its name keeps clear of that
      // too (a group's and the centre's names stand on a plate, which reads over the ring)
      const ringed =
        (standing.selected || standing.hovered) && !isHub(node)
          ? { ...node, radius: node.radius + RING.gap + RING.width / Math.sqrt(k) }
          : node
      const spots = spotsFor(ringed, variants, k, input.parentOf?.(node.id), key)
      // every place is level: a name with none stands away with a leader line when it must show, else is left out
      const fits =
        (loose: boolean) =>
        ([, spot]: (typeof spots)[number]) =>
          free(node, spot, size, loose) &&
          (isHub(node)
            ? nearestOwn(spot, node, hubs, clearance)
            : node.level === 'cluster'
              ? nearestOwn(spot, node, owners, clearance)
              : hubs.every((hub) => edgeGap(spot, hub) >= clearance))
      const found = spots.find(fits(false)) ?? (key ? spots.find(fits(true)) : undefined)
      if (found) {
        placed.push({ node, text, lines: found[0].lines, box: found[1], opacity })
        continue
      }
      if (!key) continue
      // no place by its node: the name stands away from it, the line from the node saying whose it is
      // names are never tilted: a group's short name may stack when it stands away, so it fits a tighter place
      const narrow = !stacked && node.level === 'module' ? stackedLines(node, text, key, 0) : null
      const away = standAway({
        node,
        variants: narrow ? [...variants, variantOf(narrow)] : variants,
        k,
        inner,
        free: (spot) => free(node, spot, size, true),
        rivals: rivalsOf(node, hubs, owners),
        owners,
        badges: isHub(node) ? hubBadges : looseBadges,
        placed,
        leaders,
        clearance,
      })
      if (!away) continue
      leaders.push(away.leader)
      placed.push({ node, text, lines: away.v.lines, box: away.spot, opacity, leader: away.leader })
    }
    return placed
  }
  // the names that must show, on screen, that a try left out or set away with a leader line go first in the next
  // try, the earliest first, a few times at most; the best try is kept
  const room = input.room
  const keyNodes = order.filter(
    (n) => mustShow(n) && (!room || nodeInRoom(n, room)) && input.ap(n.id) >= 0.3,
  )
  return bestTry(placeAll, order, keyNodes, HUB_RETRIES)
}
