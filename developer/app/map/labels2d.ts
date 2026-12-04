import {
  boxOverlaps,
  labelBasePx,
  HALO,
  labelBox,
  labelOpacity,
  labelOrder,
  labelShown,
  labelSizeWorld,
  labelText,
  labelTop,
  labelWeight,
  type Box,
} from './labelSpec'
import { nodeColour, type Look } from './paint2d'
import { mixColours, withAlpha, type Palette } from './palette'
import { endId, type ViewLink, type ViewNode } from './view'

/** What the names need from the moment: how strong and how grown each node is, and how many lines touch it. */
export type LabelInput = {
  dim: (id: string) => number
  ap: (id: string) => number
  degree: (id: string) => number
}

/** The colour of a name: the text colour for the centre, the domains and parts; tinted by its own colour for an area or a table. */
function labelFill(node: ViewNode, look: Look): string {
  const { palette } = look
  if (node.level === 'cluster') return mixColours(nodeColour(node, look), palette.foreground, 0.45)
  if (node.level === 'part' && (node.kind === 'data' || node.kind === 'api'))
    return mixColours(nodeColour(node, look), palette.foreground, 0.3)
  return palette.foreground
}

/** A name can never be cut, drawn over another, or lose its place: the centre, the domains, the selected and the hovered. */
const alwaysDrawn = (node: ViewNode, look: Look) =>
  node.level === 'root' ||
  node.level === 'module' ||
  node.id === look.selected ||
  node.id === look.hovered

/**
 * Draws the names to the agreed spec: level, upright, centred under each node, with a halo in the page's colour. A
 * name is shown by its zoom rules (`labelShown`), placed in order of importance (`labelOrder`), and skipped when it
 * would overlap one placed already, unless it is the centre's, a domain's, the selected or the hovered part's.
 */
export function drawLabels(
  ctx: CanvasRenderingContext2D,
  nodes: readonly ViewNode[],
  k: number,
  look: Look,
  input: LabelInput,
) {
  const { palette, focus, selected, hovered } = look
  const placed: Box[] = []
  const drawn = nodes.filter((n) => n.x !== undefined && n.y !== undefined)
  const order = labelOrder(drawn, {
    selected,
    hovered: hovered ?? null,
    focus: focus?.nodes ?? null,
    degree: input.degree,
  })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  // a canvas can take tracking from the page: names are drawn plain, so letters sit as the font spaces them
  ctx.letterSpacing = '0px'
  ctx.fontKerning = 'normal'
  // glyphs are placed by their true widths, not rounded to whole pixels, so small names keep an even rhythm
  ctx.textRendering = 'geometricPrecision'
  ctx.lineJoin = 'round'
  for (const node of order) {
    const standing = {
      selected: node.id === selected,
      hovered: node.id === hovered,
      inFocus: focus?.nodes.has(node.id) ?? false,
    }
    if (!labelShown(node, k, standing)) continue
    const opacity = labelOpacity(input.dim(node.id), input.ap(node.id))
    if (opacity <= 0) continue
    const size = labelSizeWorld(node, k)
    ctx.font = `${labelWeight(node)} ${size}px ${palette.font}`
    ctx.letterSpacing = '0px'
    const text = labelText(node.label, standing.selected || standing.hovered)
    const box = labelBox(node, { width: ctx.measureText(text).width, size, k })
    if (!alwaysDrawn(node, look) && placed.some((other) => boxOverlaps(box, other))) continue
    placed.push(box)
    paint(ctx, text, node, k, opacity, labelFill(node, look), palette)
  }
  ctx.globalAlpha = 1
}

function paint(
  ctx: CanvasRenderingContext2D,
  text: string,
  node: ViewNode,
  k: number,
  opacity: number,
  fill: string,
  palette: Palette,
) {
  const [x, y] = [node.x ?? 0, labelTop(node, k)]
  ctx.globalAlpha = opacity
  ctx.lineWidth = HALO.width / k
  ctx.strokeStyle = withAlpha(palette.background, HALO.alpha)
  ctx.strokeText(text, x, y)
  ctx.fillStyle = fill
  ctx.fillText(text, x, y)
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

/** How wide a node's name is on screen at zoom 1, in CSS pixels, so the camera can keep room for it. */
export function labelWidthPx(node: ViewNode, palette: Palette): number {
  measurer ??= document.createElement('canvas').getContext('2d')
  const size = labelBasePx(node)
  const text = labelText(node.label, false)
  if (!measurer) return text.length * size * 0.6 + size
  measurer.font = `${labelWeight(node)} ${size}px ${palette.font}`
  return measurer.measureText(text).width + size
}
