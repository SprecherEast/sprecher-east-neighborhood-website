import {
  labelBasePx,
  HALO,
  labelOpacity,
  labelOrder,
  labelShown,
  labelSizeWorld,
  labelText,
  labelWeight,
} from './labelSpec'
import { badgeHits, obbOverlaps, placements, type Oriented } from './labelPlace'
import { badgeCentre, badgeRadius } from './nodeSpec'
import { nodeColour, type Look } from './paint2d'
import { mixColours, withAlpha, type Palette } from './palette'
import { endId, type ViewLink, type ViewNode } from './view'

/** What the names need from the moment: how strong and how grown each node is, and how many lines touch it. */
export type LabelInput = {
  dim: (id: string) => number
  ap: (id: string) => number
  degree: (id: string) => number
  /** Where a node's parent is, so a name can be set along the line from it */
  parentOf?: (id: string) => { x?: number; y?: number } | undefined
}

/** The colour of a name: the text colour for the centre, the domains and parts; tinted by its own colour for an area or a table. */
function labelFill(node: ViewNode, look: Look): string {
  const { palette } = look
  if (node.level === 'cluster') return mixColours(nodeColour(node, look), palette.foreground, 0.45)
  if (node.level === 'part' && (node.kind === 'data' || node.kind === 'api'))
    return mixColours(nodeColour(node, look), palette.foreground, 0.3)
  return palette.foreground
}

/** One name set on the map: its text, the box it fills (turned if it is tilted) and how strong it is drawn. */
export type PlacedLabel = { node: ViewNode; text: string; box: Oriented; opacity: number }

/**
 * Where each name goes, in order of importance (`labelOrder`): shown by its zoom rules (`labelShown`), flat under
 * its node when that is free, else the first of its other places (`placements`: along its line from its parent, or
 * tilted by up to 45 degrees, above, beside) that crosses no name already set and no count badge. A name with no
 * free place is left out, the centre's and the domains' too: no name ever sits on another or on a badge.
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
  const badges = drawn
    .filter((n) => n.collapsed && n.level !== 'part')
    .map((n) => ({ ...badgeCentre(n.x ?? 0, n.y ?? 0, n.radius), r: badgeRadius(k) }))
  const placed: PlacedLabel[] = []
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
    const text = labelText(node.label, standing.selected || standing.hovered)
    const [w, h] = [measure(node, size, text) + 3 / k, size * 1.2]
    const box = placements(node, { w, h, k }, input.parentOf?.(node.id)).find(
      (spot) =>
        !placed.some((other) => obbOverlaps(spot, other.box)) &&
        !badges.some((badge) => badgeHits(spot, badge)),
    )
    if (box) placed.push({ node, text, box, opacity })
  }
  return placed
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
    font(label.node, label.box.h / 1.2)
    paint(ctx, label, k, labelFill(label.node, look), palette)
  }
  ctx.globalAlpha = 1
}

function paint(
  ctx: CanvasRenderingContext2D,
  { text, box, opacity }: PlacedLabel,
  k: number,
  fill: string,
  palette: Palette,
) {
  ctx.globalAlpha = opacity
  ctx.lineWidth = HALO.width / k
  ctx.strokeStyle = withAlpha(palette.background, HALO.alpha)
  ctx.fillStyle = fill
  const top = box.cy - box.h / 2
  if (box.angle === 0) {
    ctx.strokeText(text, box.cx, top)
    ctx.fillText(text, box.cx, top)
    return
  }
  // a tilted name is turned about its own centre
  ctx.save()
  ctx.translate(box.cx, box.cy)
  ctx.rotate(box.angle)
  ctx.strokeText(text, 0, -box.h / 2)
  ctx.fillText(text, 0, -box.h / 2)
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

/** How wide a node's name is on screen at zoom 1, in CSS pixels, so the camera can keep room for it. */
export function labelWidthPx(node: ViewNode, palette: Palette): number {
  measurer ??= document.createElement('canvas').getContext('2d')
  const size = labelBasePx(node)
  const text = labelText(node.label, false)
  if (!measurer) return text.length * size * 0.6 + size
  measurer.font = `${labelWeight(node)} ${size}px ${palette.font}`
  return measurer.measureText(text).width + size
}
