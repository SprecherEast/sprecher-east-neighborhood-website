import type { Box } from './labelPlan'
import { mixColours, type Palette } from './palette'
import type { ViewNode } from './view'

/** The badge's text size on screen, in CSS pixels, whatever the zoom. */
const BADGE_PX = 8.5

const hasBadge = (node: ViewNode) =>
  node.collapsed && node.size > 0 && node.level !== 'root' && node.level !== 'part'

/** The box a collapsed node's count badge takes at its upper right, in graph units, at zoom `k`. */
export function badgeBox(node: ViewNode, k: number): Box {
  const size = BADGE_PX / k
  const rx = Math.max(size * 0.95, (String(node.size).length * size * 0.62 + size * 0.7) / 2)
  const cx = (node.x ?? 0) + node.radius * 0.8
  const cy = (node.y ?? 0) - node.radius * 0.8
  return { x: cx - rx, y: cy - size * 0.95, w: rx * 2, h: size * 1.9 }
}

const meets = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * The nodes whose count badge is drawn at zoom `k`: every collapsed hub's, the largest first, leaving out one that
 * would meet a badge already kept. A badge keeps its size on screen while the nodes come closer as the reader zooms
 * out, so at a low zoom only the larger areas keep theirs (the count stays in the details and the hover card).
 */
export function keptBadges(nodes: readonly ViewNode[], k: number): Set<string> {
  const kept: Box[] = []
  const out = new Set<string>()
  for (const node of nodes.filter(hasBadge).sort((a, b) => b.size - a.size)) {
    if (node.x === undefined) continue
    const box = badgeBox(node, k)
    if (kept.some((b) => meets(b, box))) continue
    kept.push(box)
    out.add(node.id)
  }
  return out
}

/** Draws a node's count badge: its number on a disc of the page colour, ringed in the node's colour. */
export function drawBadge(
  ctx: CanvasRenderingContext2D,
  node: ViewNode,
  k: number,
  colour: string,
  palette: Palette,
) {
  const box = badgeBox(node, k)
  const size = BADGE_PX / k
  ctx.fillStyle = palette.background
  ctx.strokeStyle = palette.dark ? colour : mixColours(colour, palette.foreground, 0.25)
  ctx.lineWidth = 1 / k
  ctx.beginPath()
  ctx.roundRect(box.x, box.y, box.w, box.h, box.h / 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = palette.foreground
  ctx.font = `700 ${size}px ${palette.font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(node.size), box.x + box.w / 2, box.y + box.h / 2 + size * 0.05)
}
