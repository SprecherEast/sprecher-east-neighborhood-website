import { groupsOf, type GroupInfo } from './groups'
import {
  inset,
  LABEL_EDGE,
  LABEL_SIDE,
  labelPriority,
  labelRequired,
  labelSpots,
  placeLabels,
  type LabelCandidate,
  type Spot,
} from './labelPlan'
import { FONT_PX, fontOf, fontPx, labelText, nodeColour, type Look } from './paint2d'
import type { Palette } from './palette'
import { drawPill, drawText, type Pill } from './labelDraw'
import type { ViewNode } from './view'
import {
  awayFrom,
  clearOfLines,
  rootSegments,
  uprightMeet,
  fitSpokes,
  parents,
  spokeBoxes,
  spokeNamed,
  type Spoke,
} from './labelGeometry'
import { badgeBox, drawBadge, keptBadges } from './badges'

/** The side each name took in the last frame, so it keeps it while it stays free (`placeLabels`). */
const sides = new Map<string, number>()

/** A group's name outranks the areas around an open one, which give way to it. */
const GROUP_PRIORITY = 7_000

const groupFont = (size: number, palette: Palette) => `650 ${size}px ${palette.font}`
const groupText = (g: GroupInfo) => `${g.text.toUpperCase()}  ${g.size}`

/**
 * The places tried for a group's name, `w` wide and `h` tall, all clear of its dots: above the group, below it,
 * to its right and left, then a little further above and below.
 */
export function groupSpots(g: GroupInfo, w: number, h: number, gap: number): Spot[] {
  const at = (x: number, y: number) => ({ x, y, w, h, leader: false })
  const top = g.y - g.reach - gap - h
  const bottom = g.y + g.reach + gap
  const middle = g.y - h / 2
  return [
    at(g.x - w / 2, top),
    at(g.x - w / 2, bottom),
    at(g.x + g.reach + gap, middle),
    at(g.x - g.reach - gap - w, middle),
    at(g.x - w / 2, top - h),
    at(g.x - w / 2, bottom + h),
  ]
}

/**
 * Every name that matters, in light text on a soft shadow beside its node: below, above, right or left, else a little further out with
 * a leader line; never over another name or a lit node, every required name shown, and each keeps its side while
 * it stays free (`labelPlan.ts`). In an open area with nothing in focus, each group is named beside it, clear of its dots, in capitals
 * with its size, after its hub or its kind (`groups.ts`), the largest first where there is room, so a large area
 * reads as a few named groups.
 */
export function drawLabels(
  ctx: CanvasRenderingContext2D,
  nodes: readonly ViewNode[],
  k: number,
  look: Look,
) {
  const { palette, focus, selected } = look
  // where names may go, in graph units: the room nothing floats over (else the whole canvas), a margin in
  const t = ctx.getTransform()
  const ratio = ctx.canvas.width / Math.max(1, ctx.canvas.clientWidth || ctx.canvas.width)
  const css = look.room?.() ?? {
    x: 0,
    y: 0,
    w: ctx.canvas.width / ratio,
    h: ctx.canvas.height / ratio,
  }
  const room = {
    x: (css.x * ratio - t.e) / t.a,
    y: (css.y * ratio - t.f) / t.d,
    w: (css.w * ratio) / t.a,
    h: (css.h * ratio) / t.d,
  }
  const candidates: (LabelCandidate & { make: (spot: Spot) => Pill })[] = []
  // groups are named on an open area (the lit ones behind a focus), and when it is the area itself that is picked;
  // the mind map sets its parts on rings, not in groups
  const lit = focus ? nodes.filter((n) => focus.nodes.has(n.id)) : nodes
  const groups = (focus && selected?.startsWith('p')) || look.radial ? [] : groupsOf(lit)
  const spokes: Spoke[] = []
  const named = new Set(groups.map((g) => `${g.cluster}|${g.key}`))
  const boxes: { id: string; x: number; y: number; w: number; h: number }[] = []
  const parentOf = parents(nodes)
  // two domains or more open (Expand all): the domains' names give way where there is no room, like the areas'
  const crowded = nodes.filter((n) => n.level === 'module' && !n.collapsed).length >= 2
  // the count badges that do not meet each other at this zoom, drawn before the names (`badges.ts`)
  // the drill-down lines from the root to its domains, which the root's name keeps off
  const rootLines = rootSegments(nodes)
  // on a narrow drawing the areas' names run along their spokes, but only where upright ones would meet
  const narrow = look.narrow === true && uprightMeet(areaNames(ctx, nodes, k, palette))
  const badges = keptBadges(focus ? nodes.filter((n) => focus.nodes.has(n.id)) : nodes, k)
  for (const node of nodes)
    if (badges.has(node.id)) drawBadge(ctx, node, k, nodeColour(node, look), palette)
  for (const node of nodes) {
    if (node.x === undefined || node.y === undefined) continue
    const r = node.radius
    // faded nodes never keep a name away
    if (!focus || focus.nodes.has(node.id)) {
      boxes.push({ id: node.id, x: node.x - r, y: node.y - r, w: r * 2, h: r * 2 })
      // a count badge drawn at its upper right keeps names off it too
      if (badges.has(node.id)) boxes.push({ id: node.id, ...badgeBox(node, k) })
      // on Expand all the root keeps a clear zone a name high around it, so no domain name reads as its title
      if (crowded && node.level === 'root') {
        const zone = r + (fontPx(node) * 1.7) / k
        boxes.push({ id: node.id, x: node.x - zone, y: node.y - zone, w: zone * 2, h: zone * 2 })
      }
    }
    // a node off the room on screen is not named: its name could only be cut by the edge
    const onScreen =
      node.x >= room.x && node.x <= room.x + room.w && node.y >= room.y && node.y <= room.y + room.h
    const priority = onScreen ? labelPriority(node, focus, selected) : null
    // a hub's name is its group's, drawn over the group
    if (priority === null || (node.hub && named.has(`${node.cluster}|${node.group}`))) continue
    const size = fontPx(node) / k
    const font = fontOf(node, size, palette)
    ctx.font = font
    const text = labelText(node)
    // along its spoke in the mind map and, for an area, on Expand all, where upright names would meet
    if (spokeNamed(node, nodes, look.radial === true, narrow)) {
      spokes.push({ node, text, font, priority, w: ctx.measureText(text).width, h: size * 1.3 })
      continue
    }
    const w = ctx.measureText(text).width + size
    const from = { x: node.x, y: node.y, r }
    candidates.push({
      id: node.id,
      priority,
      required: labelRequired(node, focus, selected),
      spots: clearOfLines(
        labelSpots(
          node.x,
          node.y,
          r,
          w,
          size * 1.7,
          3 / k,
          awayFrom(node, parentOf(node)),
          // a domain whose areas fan out beyond it is named on the root's side, clear of the fan
          crowded && node.level === 'module' ? 'flank' : 'away',
        ),
        node.level === 'root' ? rootLines : [],
      ),
      make: (spot) => ({ text, font, size, spot, from }),
    })
  }
  for (const g of groups) {
    const size = FONT_PX.group / k
    const font = groupFont(size, palette)
    ctx.font = font
    const text = groupText(g)
    const w = ctx.measureText(text).width + size * 1.4
    candidates.push({
      id: `group:${g.cluster}|${g.key}`,
      priority: GROUP_PRIORITY + g.size,
      // the largest groups are named first; one with no free room waits until the reader zooms in
      required: false,
      spots: groupSpots(g, w, size * 1.8, 4 / k),
      make: (spot) => ({ text, font, size, spot, quiet: true }),
    })
  }
  const bounds = inset(room, LABEL_SIDE / k, LABEL_EDGE / k)
  // in turn: the names that must show, then the names along spokes clear of them, then the rest clear of both
  const forced = placeLabels(
    candidates.filter((c) => c.required),
    boxes,
    bounds,
    sides,
  )
  const kept = fitSpokes(spokes, bounds, k, [...forced.values()])
  const avoid = [...forced.values(), ...spokeBoxes(kept)].map((b) => ({ ...b, id: '' }))
  const rest = placeLabels(
    candidates.filter((c) => !c.required),
    [...boxes, ...avoid],
    bounds,
    sides,
  )
  for (const c of candidates) {
    const spot = forced.get(c.id) ?? rest.get(c.id)
    if (spot) drawPill(ctx, c.make(spot), k, palette)
  }
  for (const { text, font, at } of kept) {
    ctx.save()
    ctx.translate(at.x, at.y)
    ctx.rotate(at.angle)
    drawText(ctx, text, font, 0, 0, palette.foreground, palette, at.align)
    ctx.restore()
  }
}

/** Each drawn area's upright name, centred under it, as `uprightMeet` measures it. */
function areaNames(
  ctx: CanvasRenderingContext2D,
  nodes: readonly ViewNode[],
  k: number,
  palette: Palette,
) {
  return nodes
    .filter((n) => n.level === 'cluster' && n.x !== undefined && n.y !== undefined)
    .map((n) => {
      const size = fontPx(n) / k
      ctx.font = fontOf(n, size, palette)
      const w = ctx.measureText(labelText(n)).width + size
      return { x: n.x ?? 0, y: n.y ?? 0, r: n.radius, w, h: size * 1.7 }
    })
}
