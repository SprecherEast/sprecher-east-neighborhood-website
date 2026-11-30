import type { Focus } from './focus'
import { kindByKey, kindColour } from './kinds'
import { labelPriority, placeLabels, type LabelCandidate } from './labelPlan'
import { mixColours, withAlpha, type Palette } from './palette'
import type { ViewNode } from './view'

/** What the drawing needs to know about the moment: the theme, the focus and the selected node. */
export type Look = {
  palette: Palette
  focus: Focus | null
  selected: string | null
}

/** A faded node keeps a tenth of its strength, so the shape of the map stays readable behind a focus. */
export const FADED = 0.1

const shades = new Map<string, { light: string; deep: string }>()

/** The light and the shadow side of a sphere in `colour`, worked out once per colour. */
function shadesOf(colour: string, palette: Palette) {
  // the shadow side darkens toward the theme's darkest colour: the page in a dark theme, the text in a light one
  const shadow = palette.dark ? palette.background : palette.foreground
  const key = `${colour}|${palette.highlight}|${shadow}`
  let known = shades.get(key)
  if (!known) {
    known = {
      light: mixColours(colour, palette.highlight, 0.6),
      deep: mixColours(colour, shadow, 0.35),
    }
    shades.set(key, known)
  }
  return known
}

/** A closed cluster in its own colour, a part in its kind's. */
export function nodeColour(node: ViewNode, palette: Palette): string {
  return node.part < 0 ? palette.tokens[node.tone] : kindColour(kindByKey(node.kind), palette)
}

/** Draws one node: a soft glow, a glossy sphere lit from the upper left, and the marks of a cluster or a selection. */
export function drawNode(ctx: CanvasRenderingContext2D, node: ViewNode, k: number, look: Look) {
  const { palette, focus, selected } = look
  const x = node.x ?? 0
  const y = node.y ?? 0
  const r = node.radius
  const colour = nodeColour(node, palette)
  const lit = !focus || focus.nodes.has(node.id)
  ctx.globalAlpha = lit ? 1 : FADED
  if (lit && (node.part < 0 || focus)) {
    const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1)
    glow.addColorStop(0, withAlpha(colour, palette.dark ? 0.4 : 0.25))
    glow.addColorStop(1, withAlpha(colour, 0))
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(x, y, r * 2.1, 0, Math.PI * 2)
    ctx.fill()
  }
  const { light, deep } = shadesOf(colour, palette)
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
  body.addColorStop(0, light)
  body.addColorStop(0.45, colour)
  body.addColorStop(1, deep)
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  if (node.part < 0) {
    // a closed cluster: a dashed ring says there is more inside
    ctx.strokeStyle = withAlpha(colour, 0.75)
    ctx.lineWidth = 1.4 / k
    ctx.setLineDash([4 / k, 3 / k])
    ctx.beginPath()
    ctx.arc(x, y, r + 4 / k + 1.5, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (node.id === selected) {
    ctx.strokeStyle = palette.foreground
    ctx.lineWidth = 2 / k
    ctx.beginPath()
    ctx.arc(x, y, r + 3 / k, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

/** The size of a name on screen, in CSS pixels, whatever the zoom. */
const FONT_PX = { cluster: 13, part: 11.5 }

/** The text and look of a node's name: a cluster says how many parts it holds. */
function labelText(node: ViewNode) {
  return node.part < 0 ? `${node.label}  ${node.size}` : node.label
}

/** Every node's name that matters and fits, drawn on a pill under the node, never over another name or node. */
export function drawLabels(
  ctx: CanvasRenderingContext2D,
  nodes: readonly ViewNode[],
  k: number,
  look: Look,
) {
  const { palette, focus, selected } = look
  const candidates: (LabelCandidate & { node: ViewNode; size: number })[] = []
  const boxes: { id: string; x: number; y: number; w: number; h: number }[] = []
  for (const node of nodes) {
    if (node.x === undefined || node.y === undefined) continue
    const r = node.radius
    // faded nodes never keep a name away
    if (!focus || focus.nodes.has(node.id))
      boxes.push({ id: node.id, x: node.x - r, y: node.y - r, w: r * 2, h: r * 2 })
    const priority = labelPriority(node, focus, selected, k)
    if (priority === null) continue
    const size = (node.part < 0 ? FONT_PX.cluster : FONT_PX.part) / k
    ctx.font = `${node.part < 0 ? 600 : 500} ${size}px ${palette.font}`
    const w = ctx.measureText(labelText(node)).width + size
    const h = size * 1.7
    const box = { x: node.x - w / 2, y: node.y + r + 3 / k, w, h }
    candidates.push({ id: node.id, priority, box, node, size })
  }
  const shown = placeLabels(candidates, boxes)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const c of candidates) {
    if (!shown.has(c.id)) continue
    const { box, node, size } = c
    ctx.fillStyle = withAlpha(palette.card, 0.82)
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.w, box.h, box.h / 2)
    ctx.fill()
    ctx.font = `${node.part < 0 ? 600 : 500} ${size}px ${palette.font}`
    ctx.fillStyle = palette.foreground
    ctx.fillText(labelText(node), node.x ?? 0, box.y + box.h / 2)
  }
}

/**
 * A soft ground of its area's colour under the parts of each open area, so an opened area still reads as one
 * group. Drawn before the lines and nodes.
 */
export function drawGrounds(ctx: CanvasRenderingContext2D, nodes: readonly ViewNode[], look: Look) {
  const areas = new Map<string, ViewNode[]>()
  for (const node of nodes)
    if (node.part >= 0 && node.x !== undefined)
      areas.set(node.cluster, [...(areas.get(node.cluster) ?? []), node])
  for (const parts of areas.values()) {
    if (parts.length < 2) continue
    const cx = parts.reduce((sum, n) => sum + (n.x ?? 0), 0) / parts.length
    const cy = parts.reduce((sum, n) => sum + (n.y ?? 0), 0) / parts.length
    const reach =
      Math.max(...parts.map((n) => Math.hypot((n.x ?? 0) - cx, (n.y ?? 0) - cy) + n.radius)) + 24
    const colour = look.palette.tokens[parts[0].tone]
    const fade = look.focus ? 0.5 : 1
    const ground = ctx.createRadialGradient(cx, cy, reach * 0.2, cx, cy, reach)
    ground.addColorStop(0, withAlpha(colour, (look.palette.dark ? 0.12 : 0.1) * fade))
    ground.addColorStop(1, withAlpha(colour, 0))
    ctx.fillStyle = ground
    ctx.beginPath()
    ctx.arc(cx, cy, reach, 0, Math.PI * 2)
    ctx.fill()
  }
}
