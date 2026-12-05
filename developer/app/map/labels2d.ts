import {
  labelBasePx,
  HALO,
  labelText,
  labelWeight,
  stackedLines,
  onPlate,
  PLATE,
  LEADER,
} from './labelSpec'
import { placeLabels, type LabelInput, type PlacedLabel } from './labelPlacing'
import { nodeColour, type Look } from './paint2d'
import { mixColours, withAlpha, type Palette } from './palette'
import { endId, type ViewLink, type ViewNode } from './view'

/** The colour of a name: the text colour for the centre, the domains and parts; tinted by its own colour for an area or a table. */
function labelFill(node: ViewNode, look: Look): string {
  const { palette } = look
  if (node.level === 'cluster') return mixColours(nodeColour(node, look), palette.foreground, 0.45)
  if (node.level === 'part' && (node.kind === 'data' || node.kind === 'api'))
    return mixColours(nodeColour(node, look), palette.foreground, 0.3)
  return palette.foreground
}

/**
 * Draws the names to the agreed spec: upright, never tilted more than 45 degrees, centred under each node where
 * there is room and otherwise set clear of the others (`placeLabels`), with a halo in the page's colour.
 */
export function drawLabels(
  ctx: CanvasRenderingContext2D,
  nodes: readonly ViewNode[],
  k: number,
  look: Look,
  input: LabelInput,
) {
  const { palette } = look
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  // a canvas can take tracking from the page: names are drawn plain, so letters sit as the font spaces them
  ctx.letterSpacing = '0px'
  ctx.fontKerning = 'normal'
  // glyphs are placed by their true widths, not rounded to whole pixels, so small names keep an even rhythm
  ctx.textRendering = 'geometricPrecision'
  ctx.lineJoin = 'round'
  const font = (node: ViewNode, size: number) => {
    ctx.font = `${labelWeight(node)} ${size}px ${palette.font}`
    ctx.letterSpacing = '0px'
  }
  const placed = placeLabels(nodes, k, look, input, (node, size, text) => {
    font(node, size)
    return ctx.measureText(text).width
  })
  for (const label of placed) {
    font(label.node, label.box.h / label.lines.length / 1.2)
    paint(ctx, label, k, labelFill(label.node, look), palette)
  }
  ctx.globalAlpha = 1
}

function paint(
  ctx: CanvasRenderingContext2D,
  { node, lines, box, opacity, leader }: PlacedLabel,
  k: number,
  fill: string,
  palette: Palette,
) {
  ctx.globalAlpha = opacity
  if (leader) {
    // a name set away from its node: a hairline in the name's colour leads from the node's edge to it
    ctx.save()
    ctx.globalAlpha = opacity * LEADER.alpha
    ctx.strokeStyle = fill
    ctx.lineWidth = LEADER.width / k
    ctx.beginPath()
    ctx.moveTo(leader.x0, leader.y0)
    ctx.lineTo(leader.x1, leader.y1)
    ctx.stroke()
    ctx.restore()
  }
  if (onPlate(node)) {
    // an open hub's name sits in its own fan of lines: a plate in the page's colour keeps it readable
    const [px, py] = [PLATE.pad.x / k, PLATE.pad.y / k]
    ctx.save()
    ctx.translate(box.cx, box.cy)
    ctx.rotate(box.angle)
    ctx.fillStyle = withAlpha(palette.background, PLATE.alpha)
    ctx.beginPath()
    ctx.roundRect(
      -box.w / 2 - px,
      -box.h / 2 - py,
      box.w + 2 * px,
      box.h + 2 * py,
      PLATE.radius / k,
    )
    ctx.fill()
    ctx.restore()
  }
  ctx.lineWidth = HALO.width / k
  ctx.strokeStyle = withAlpha(palette.background, HALO.alpha)
  ctx.fillStyle = fill
  // each line centred, one under the other
  const step = box.h / lines.length
  const write = (x: number, top: number) =>
    lines.forEach((line, i) => {
      ctx.strokeText(line, x, top + i * step)
      ctx.fillText(line, x, top + i * step)
    })
  if (box.angle === 0) return write(box.cx, box.cy - box.h / 2)
  // a tilted name is turned about its own centre
  ctx.save()
  ctx.translate(box.cx, box.cy)
  ctx.rotate(box.angle)
  write(0, -box.h / 2)
  ctx.restore()
}

/** Where each node's parent in the drill-down is (the centre has none): the start of the line that opens it. */
export function parentsOf(
  nodes: readonly ViewNode[],
  links: readonly ViewLink[],
): (id: string) => ViewNode | undefined {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const parent = new Map<string, ViewNode>()
  for (const link of links) {
    if (!link.tree) continue
    const from = typeof link.source === 'string' ? byId.get(link.source) : link.source
    if (from) parent.set(endId(link.target), from)
  }
  return (id) => parent.get(id)
}

/** How many lines touch each node, as a lookup. */
export function degreeOf(links: readonly ViewLink[]): (id: string) => number {
  const counts = new Map<string, number>()
  for (const link of links)
    for (const end of [link.source, link.target]) {
      const id = endId(end)
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  return (id) => counts.get(id) ?? 0
}

let measurer: CanvasRenderingContext2D | null = null

/**
 * The box of a node's name on screen at zoom 1, in CSS pixels, so the camera can keep room for it: stacked where the
 * name may be (`stackedLines`), the narrowest it can be drawn, with its size again as room. `measure` gives a
 * line's width at the name's size.
 */
export function nameBox(
  node: ViewNode,
  measure: (line: string, size: number) => number,
): { w: number; h: number } {
  const size = labelBasePx(node)
  const text = labelText(node.label, false)
  const lines = stackedLines(node, text) ?? [text]
  return {
    w: Math.max(...lines.map((line) => measure(line, size))) + size,
    h: size * 1.2 * lines.length,
  }
}

/** `nameBox`, measured in the map's font on a canvas of its own. */
export function labelBoxPx(node: ViewNode, palette: Palette): { w: number; h: number } {
  measurer ??= document.createElement('canvas').getContext('2d')
  const ctx = measurer
  return nameBox(node, (line, size) => {
    if (!ctx) return line.length * size * 0.6
    ctx.font = `${labelWeight(node)} ${size}px ${palette.font}`
    return ctx.measureText(line).width
  })
}
