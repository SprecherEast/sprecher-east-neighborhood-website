import type { Rect } from './fitView'
import type { Focus } from './focus'
import { pulseAt, ringDashOffset } from './focusMotion'
import { kindByKey, kindColour } from './kinds'
import { isPinned } from './pins'
import { mixColours, withAlpha, type Palette } from './palette'
import type { ViewNode } from './view'

/** What the drawing needs to know about the moment: the theme, the areas' colours, the focus, the selection. */
export type Look = {
  palette: Palette
  /** The areas' colours, by `ViewNode.tone` (`spreadColours`) */
  areas: readonly string[]
  focus: Focus | null
  selected: string | null
  /** The node under the pointer, on the map or in a panel list: it wears a turning ring like the selected one */
  hovered?: string | null
  /** The part of the drawing nothing floats over now, in CSS pixels from its top left: names stay inside it */
  room?: () => Rect
  /** The mind map: the names of the areas and parts run outward along their spokes */
  radial?: boolean
  /** A narrow drawing (a phone): the areas' names run along their spokes too */
  narrow?: boolean
}

/** A node outside a traced path keeps a tenth of its strength, so the shape of the map stays readable behind it. */
export const FADED = 0.1

/** A node outside a hover or selection focus keeps about a seventh more: the context stays a little clearer. */
export const FOCUS_FADED = 0.15

/** How much of its strength a faded node keeps, by what faded it. */
export const fadedLevel = (focus: Pick<Focus, 'traced'> | null) =>
  focus?.traced ? FADED : FOCUS_FADED

/**
 * What changes from one frame to the next: the time, whether the ring and the glow move (motion allowed and the
 * reader active), how lit the node is (0 faded, 1 lit; the focus's own answer when not given, `Fade`) and how far it
 * has grown in.
 */
export type Frame = {
  now: number
  animate: boolean
  lit?: number
  /** How far the node has grown in, 0 before it starts to a little over 1 at its peak, 1 once grown (`Entrance`) */
  grow?: number
}

/** The gap, in CSS pixels, between a part's circle and its turning ring. */
const RING_GAP_PX = 7

/** The colour a node glows in: the root in the theme's light, an endpoint or a table in its kind's, the rest in its domain's. */
export function nodeColour(node: ViewNode, look: Pick<Look, 'palette' | 'areas'>): string {
  if (node.level === 'root') return look.palette.highlight
  if (node.level === 'part' && (node.kind === 'api' || node.kind === 'data'))
    return kindColour(kindByKey(node.kind), look.palette)
  return look.areas[node.tone % Math.max(1, look.areas.length)] ?? look.palette.primary
}

const circle = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
}

/** A faded node is a dot no wider than this on screen, in CSS pixels, so a large area leaves no pale disc. */
export const FADED_DOT_PX = 3.5

/**
 * Draws one node as a bright dot of light: a wide soft glow, a core that whitens toward its middle, and the marks
 * of its level. The root, a domain and an area are rings round their core, dashed while collapsed, with a badge
 * counting what they hold (drawn with the names, so badges never meet, `badges.ts`); a part with watch-outs carries a small warning dot; the selected node a ring of light.
 * A faded one is a small dim dot, so the shape of the map stays without blotches behind a focus.
 */
export function drawNode(
  ctx: CanvasRenderingContext2D,
  node: ViewNode,
  k: number,
  look: Look,
  frame: Frame = { now: 0, animate: false },
) {
  const grow = frame.grow ?? 1
  if (grow <= 0) return
  if (grow === 1) return paintNode(ctx, node, k, look, frame)
  // growing in: drawn at a share of its size about its middle
  const x = node.x ?? 0
  const y = node.y ?? 0
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(grow, grow)
  ctx.translate(-x, -y)
  paintNode(ctx, node, k, look, frame)
  ctx.restore()
}

function paintNode(
  ctx: CanvasRenderingContext2D,
  node: ViewNode,
  k: number,
  look: Look,
  frame: Frame,
) {
  const { palette, focus, selected } = look
  const x = node.x ?? 0
  const y = node.y ?? 0
  const r = node.radius
  const colour = nodeColour(node, look)
  const lit = frame.lit ?? (focus && !focus.nodes.has(node.id) ? 0 : 1)
  if (lit < 1) {
    // what a faded node leaves behind: a small dim dot, under the node while it fades in or out
    if (lit < 0.02 && pulses(node, look)) drawPulse(ctx, x, y, r, palette, frame)
    ctx.fillStyle = withAlpha(colour, fadedLevel(focus) * 2)
    circle(ctx, x, y, Math.min(r, FADED_DOT_PX / k))
    ctx.fill()
    if (lit < 0.02) {
      // the selected and the hovered part keep their ring whatever the focus is
      if (marked(node, look)) drawRing(ctx, x, y, r, k, palette, frame)
      return
    }
    ctx.globalAlpha = lit
  }
  const root = node.level === 'root'
  // the root is a sphere of light with a wide halo; every other node a dot with a softer glow
  const reach = root ? r * 5 : r * 3.2
  const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, reach)
  // a glow is softer on a light surface, where a strong halo reads as a smudge
  const strength = (root ? 0.75 : 0.55) * (palette.dark ? 1 : 0.6)
  glow.addColorStop(0, withAlpha(root ? palette.primary : colour, strength))
  glow.addColorStop(1, withAlpha(root ? palette.primary : colour, 0))
  ctx.fillStyle = glow
  circle(ctx, x, y, reach)
  ctx.fill()
  if (pulses(node, look)) drawPulse(ctx, x, y, r, palette, frame)
  const hub = node.level !== 'part'
  const core = root ? r : hub ? r * 0.62 : r
  // lit from the upper left, so each body reads as a sphere rather than a flat disc
  const body = ctx.createRadialGradient(x - core * 0.3, y - core * 0.35, core * 0.05, x, y, core)
  for (const [at, c] of sphereStops(node, look)) body.addColorStop(at, c)
  ctx.fillStyle = body
  circle(ctx, x, y, core)
  ctx.fill()
  if (root) {
    // a thin rim of light round the root's edge, the way light wraps a glass sphere
    ctx.strokeStyle = withAlpha(palette.highlight, 0.55)
    ctx.lineWidth = Math.max(1 / k, r * 0.06)
    circle(ctx, x, y, r - ctx.lineWidth / 2)
    ctx.stroke()
  }
  if (hub && (!root || node.collapsed)) {
    ctx.strokeStyle = ringColour(node, look)
    ctx.lineWidth = Math.max(1.2 / k, r * 0.12)
    if (node.collapsed) ctx.setLineDash([3 / k, 2.5 / k])
    // the root's ring stands just outside its sphere; the other hubs' rings round their smaller core
    circle(ctx, x, y, root ? r + 3 / k : r)
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (node.warns) {
    ctx.fillStyle = palette.warning
    circle(ctx, x + r * 0.75, y - r * 0.75, Math.max(r * 0.35, 1.8 / k))
    ctx.fill()
  }
  if (node.id === selected) {
    ctx.strokeStyle = palette.foreground
    ctx.lineWidth = 1.6 / k
    circle(ctx, x, y, r + 3.5 / k)
    ctx.stroke()
  }
  if (isPinned(node)) {
    // a small dot under a pinned node, outside its glow ring
    ctx.fillStyle = palette.foreground
    circle(ctx, x, y + r + 4 / k, 2.2 / k)
    ctx.fill()
  }
  if (lit < 1) ctx.globalAlpha = 1
  if (marked(node, look)) drawRing(ctx, x, y, r, k, palette, frame)
}

/** The selected and the hovered part wear a turning ring. */
const marked = (node: ViewNode, look: Look) => node.id === look.selected || node.id === look.hovered

/** The centre, the domains, the selected part and the parts of a traced path breathe with a soft glow. */
const pulses = (node: ViewNode, look: Look) =>
  node.level === 'root' ||
  node.level === 'module' ||
  node.id === look.selected ||
  (look.focus?.traced === true && look.focus.nodes.has(node.id))

/** The soft glow in the map's own colour, at a low strength, rising and falling slowly (still with reduced motion). */
function drawPulse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  palette: Palette,
  frame: Frame,
) {
  const reach = r * 3.8
  const strength = (0.1 + 0.16 * pulseAt(frame.now, frame.animate)) * (palette.dark ? 1 : 0.6)
  const halo = ctx.createRadialGradient(x, y, r * 0.6, x, y, reach)
  halo.addColorStop(0, withAlpha(palette.glow, strength))
  halo.addColorStop(1, withAlpha(palette.glow, 0))
  ctx.fillStyle = halo
  circle(ctx, x, y, reach)
  ctx.fill()
}

/** A thin dashed ring a few pixels outside the circle, its dashes sliding slowly round it (still with reduced motion). */
function drawRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  k: number,
  palette: Palette,
  frame: Frame,
) {
  ctx.strokeStyle = palette.foreground
  ctx.lineWidth = 1.1 / k
  ctx.setLineDash([5 / k, 4 / k])
  ctx.lineDashOffset = ringDashOffset(frame.now, k, frame.animate)
  circle(ctx, x, y, r + RING_GAP_PX / k)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineDashOffset = 0
}

/**
 * The colour of a hub's ring (dashed while it holds more): the root's in the map's accent, the others in their own
 * colour, lifted toward the light in dark mode and deepened toward the text in light mode, so the ring reads at
 * 3:1 or better on the surface either way.
 */
export function ringColour(node: ViewNode, look: Pick<Look, 'palette' | 'areas'>): string {
  const { palette } = look
  if (node.level === 'root') return palette.primary
  const colour = nodeColour(node, look)
  return palette.dark
    ? mixColours(colour, palette.highlight, 0.3)
    : mixColours(colour, palette.foreground, 0.25)
}

/**
 * The colour stops of a node's body, from the lit point to its edge: the root a sphere of the theme's light falling
 * to a deep rim in its accent; every other node from a whitened centre to its own colour.
 */
export function sphereStops(
  node: ViewNode,
  look: Pick<Look, 'palette' | 'areas'>,
): [number, string][] {
  const { palette } = look
  // in dark mode the accent is a light green, so the rim falls further toward the surface to keep the shading
  if (node.level === 'root')
    return palette.dark
      ? [
          [0, palette.highlight],
          [0.3, mixColours(palette.highlight, palette.primary, 0.45)],
          [0.7, mixColours(palette.primary, palette.background, 0.3)],
          [1, mixColours(palette.primary, palette.background, 0.65)],
        ]
      : [
          [0, palette.highlight],
          [0.35, mixColours(palette.highlight, palette.primary, 0.3)],
          [0.8, mixColours(palette.primary, palette.highlight, 0.15)],
          [1, mixColours(palette.primary, palette.background, 0.35)],
        ]
  const colour = nodeColour(node, look)
  return [
    [0, mixColours(colour, palette.highlight, 0.85)],
    [0.55, mixColours(colour, palette.highlight, 0.25)],
    [1, colour],
  ]
}

/** The size of a name on screen, in CSS pixels, whatever the zoom. */
export const FONT_PX = { root: 15, module: 14, cluster: 12.5, part: 11, group: 10.5 }

/** The size of a node's name on screen, by its level. */
export const fontPx = (node: ViewNode) => FONT_PX[node.level]

/** The longest a part's name runs on the map before it is cut with an ellipsis (a rule's name is a sentence). */
export const NAME_CHARS = 30

/** The text of a node's name: its name alone (a collapsed node's count is on its badge), a long one cut short. */
export const labelText = (node: ViewNode) =>
  node.level === 'part' && node.label.length > NAME_CHARS
    ? `${node.label.slice(0, NAME_CHARS - 1).trimEnd()}…`
    : node.label

/** The font of a node's name: bolder for the root, the domains and the areas. */
export const fontOf = (node: ViewNode, size: number, palette: Palette) =>
  `${node.level === 'part' ? 500 : 650} ${size}px ${palette.font}`

let measurer: CanvasRenderingContext2D | null = null

/** How wide a node's name is on screen, in CSS pixels, so the camera can keep room for it. */
export function labelWidthPx(node: ViewNode, palette: Palette): number {
  measurer ??= document.createElement('canvas').getContext('2d')
  const size = fontPx(node)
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
