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
import { FONT_PX, fontOf, fontPx, labelText, type Look } from './paint2d'
import { withAlpha, type Palette } from './palette'
import type { ViewNode } from './view'

/** The side each name took in the last frame, so it keeps it while it stays free (`placeLabels`). */
const sides = new Map<string, number>()

/** A group's name outranks the areas around an open one, which give way to it. */
const GROUP_PRIORITY = 7_000

type Pill = {
  text: string
  font: string
  size: number
  spot: Spot
  from?: { x: number; y: number; r: number }
  /** A group's name, quieter than a node's */
  quiet?: boolean
}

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
  const spokes: { node: ViewNode; text: string; font: string }[] = []
  const named = new Set(groups.map((g) => `${g.cluster}|${g.key}`))
  const boxes: { id: string; x: number; y: number; w: number; h: number }[] = []
  for (const node of nodes) {
    if (node.x === undefined || node.y === undefined) continue
    const r = node.radius
    // faded nodes never keep a name away
    if (!focus || focus.nodes.has(node.id)) {
      boxes.push({ id: node.id, x: node.x - r, y: node.y - r, w: r * 2, h: r * 2 })
      // a collapsed node's count badge at its upper right keeps names off it too
      if (node.collapsed && node.level !== 'root')
        boxes.push({
          id: node.id,
          x: node.x + r * 0.8 - 9 / k,
          y: node.y - r * 0.8 - 8 / k,
          w: 18 / k,
          h: 16 / k,
        })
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
    // in the mind map the areas' and parts' names run outward along their spokes, where they never meet
    if (look.radial && (node.level === 'cluster' || node.level === 'part')) {
      spokes.push({ node, text, font })
      continue
    }
    const w = ctx.measureText(text).width + size
    const from = { x: node.x, y: node.y, r }
    candidates.push({
      id: node.id,
      priority,
      required: labelRequired(node, focus, selected),
      spots: labelSpots(node.x, node.y, r, w, size * 1.7, 3 / k),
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
  const placed = placeLabels(candidates, boxes, inset(room, LABEL_SIDE / k, LABEL_EDGE / k), sides)
  for (const c of candidates) {
    const spot = placed.get(c.id)
    if (spot) drawPill(ctx, c.make(spot), k, palette)
  }
  for (const { node, text, font } of spokes) {
    // clear of a collapsed area's count badge, at its upper right
    const at = radialLabel(node, (node.collapsed ? 16 : 4) / k)
    ctx.save()
    ctx.translate(at.x, at.y)
    ctx.rotate(at.angle)
    drawText(ctx, text, font, 0, 0, palette.foreground, palette, at.align)
    ctx.restore()
  }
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

/** Light text on a soft shadow of the page's darkest colour: readable over lines and glow alike. */
function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  x: number,
  y: number,
  colour: string,
  palette: Palette,
  align: CanvasTextAlign = 'center',
) {
  ctx.font = font
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.shadowColor = palette.background
  ctx.shadowBlur = 6
  ctx.fillStyle = colour
  ctx.fillText(text, x, y)
  ctx.fillText(text, x, y)
  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'
}

function drawPill(ctx: CanvasRenderingContext2D, pill: Pill, k: number, palette: Palette) {
  const { spot, from } = pill
  const cx = spot.x + spot.w / 2
  const cy = spot.y + spot.h / 2
  if (spot.leader && from) {
    const angle = Math.atan2(cy - from.y, cx - from.x)
    ctx.strokeStyle = withAlpha(palette.muted, 0.7)
    ctx.lineWidth = 1 / k
    ctx.beginPath()
    ctx.moveTo(from.x + Math.cos(angle) * from.r, from.y + Math.sin(angle) * from.r)
    ctx.lineTo(cx, cy)
    ctx.stroke()
  }
  drawText(
    ctx,
    pill.text,
    pill.font,
    cx,
    cy,
    pill.quiet ? palette.muted : palette.foreground,
    palette,
  )
}
