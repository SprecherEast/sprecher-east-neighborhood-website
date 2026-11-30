import type { Rect } from './fitView'
import type { Focus } from './focus'
import { kindByKey, kindColour } from './kinds'
import { mixColours, withAlpha, type Palette } from './palette'
import type { ViewNode } from './view'

/** What the drawing needs to know about the moment: the theme, the areas' colours, the focus, the selection. */
export type Look = {
  palette: Palette
  /** The areas' colours, by `ViewNode.tone` (`spreadColours`) */
  areas: readonly string[]
  focus: Focus | null
  selected: string | null
  /** The part of the drawing nothing floats over now, in CSS pixels from its top left: names stay inside it */
  room?: () => Rect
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

/** A closed cluster in its area's colour, a part in its kind's. */
export function nodeColour(node: ViewNode, look: Pick<Look, 'palette' | 'areas'>): string {
  return node.part < 0
    ? look.areas[node.tone % look.areas.length]
    : kindColour(kindByKey(node.kind), look.palette)
}

const circle = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
}

/** A faded node is a dot no wider than this on screen, in CSS pixels, so a large area leaves no pale disc. */
export const FADED_DOT_PX = 3.5

/**
 * Draws one node: a soft glow, a glossy sphere lit from the upper left, and the marks of a cluster or a selection.
 * A faded one is a small dot of its colour, so the shape of the map stays without blotches behind a focus.
 */
export function drawNode(ctx: CanvasRenderingContext2D, node: ViewNode, k: number, look: Look) {
  const { palette, focus, selected } = look
  const x = node.x ?? 0
  const y = node.y ?? 0
  const r = node.radius
  const colour = nodeColour(node, look)
  if (focus && !focus.nodes.has(node.id)) {
    ctx.fillStyle = withAlpha(colour, FADED * 2.5)
    circle(ctx, x, y, Math.min(r, FADED_DOT_PX / k))
    ctx.fill()
    return
  }
  if (node.part < 0 || focus) {
    const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1)
    glow.addColorStop(0, withAlpha(colour, palette.dark ? 0.4 : 0.25))
    glow.addColorStop(1, withAlpha(colour, 0))
    ctx.fillStyle = glow
    circle(ctx, x, y, r * 2.1)
    ctx.fill()
  }
  const { light, deep } = shadesOf(colour, palette)
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
  body.addColorStop(0, light)
  body.addColorStop(0.45, colour)
  body.addColorStop(1, deep)
  ctx.fillStyle = body
  circle(ctx, x, y, r)
  ctx.fill()
  if (node.part < 0) {
    // a closed cluster: a dashed ring says there is more inside
    ctx.strokeStyle = withAlpha(colour, 0.75)
    ctx.lineWidth = 1.4 / k
    ctx.setLineDash([4 / k, 3 / k])
    circle(ctx, x, y, r + 4 / k + 1.5)
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (node.id === selected) {
    ctx.strokeStyle = palette.foreground
    ctx.lineWidth = 2 / k
    circle(ctx, x, y, r + 3 / k)
    ctx.stroke()
  }
}

/** The size of a name on screen, in CSS pixels, whatever the zoom. */
export const FONT_PX = { cluster: 13, part: 11.5, group: 11 }

/** The text of a node's name: a cluster says how many parts it holds. */
export const labelText = (node: ViewNode) =>
  node.part < 0 ? `${node.label}  ${node.size}` : node.label

const fontOf = (node: ViewNode, size: number, palette: Palette) =>
  `${node.part < 0 ? 600 : 500} ${size}px ${palette.font}`

let measurer: CanvasRenderingContext2D | null = null

/** How wide a node's name pill is on screen, in CSS pixels, so the camera can keep room for it. */
export function labelWidthPx(node: ViewNode, palette: Palette): number {
  measurer ??= document.createElement('canvas').getContext('2d')
  const size = node.part < 0 ? FONT_PX.cluster : FONT_PX.part
  if (!measurer) return labelText(node).length * size * 0.6 + size
  measurer.font = fontOf(node, size, palette)
  return measurer.measureText(labelText(node)).width + size
}

/**
 * A soft ground of its area's colour under the parts of each open area, so an opened area still reads as one
 * group. Drawn before the lines and nodes.
 */
export function drawGrounds(ctx: CanvasRenderingContext2D, nodes: readonly ViewNode[], look: Look) {
  const areas = new Map<string, ViewNode[]>()
  for (const node of nodes) {
    if (node.part < 0 || node.x === undefined) continue
    const parts = areas.get(node.cluster)
    if (parts) parts.push(node)
    else areas.set(node.cluster, [node])
  }
  for (const parts of areas.values()) {
    if (parts.length < 2) continue
    const cx = parts.reduce((sum, n) => sum + (n.x ?? 0), 0) / parts.length
    const cy = parts.reduce((sum, n) => sum + (n.y ?? 0), 0) / parts.length
    let reach = 0
    for (const n of parts)
      reach = Math.max(reach, Math.hypot((n.x ?? 0) - cx, (n.y ?? 0) - cy) + n.radius)
    reach += 24
    const colour = look.areas[parts[0].tone % look.areas.length]
    const strength = (look.palette.dark ? 0.12 : 0.1) * (look.focus ? 0.5 : 1)
    const ground = ctx.createRadialGradient(cx, cy, reach * 0.2, cx, cy, reach)
    ground.addColorStop(0, withAlpha(colour, strength))
    ground.addColorStop(1, withAlpha(colour, 0))
    ctx.fillStyle = ground
    circle(ctx, cx, cy, reach)
    ctx.fill()
  }
}
