import { plural } from './disclosure'
import { FOUNDATION_ID } from './foundation'
import { typeTag } from './kinds'
import { connections } from './links'
import type { MapModel } from './model'
import type { ViewNode } from './view'

const WHAT_IS_INSIDE: Record<ViewNode['level'], string> = {
  root: 'group',
  module: 'area',
  cluster: 'part',
  part: 'part',
}

const counted = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The short hints the hover card joins under the summary with " · ". */
export function hoverHints(model: MapModel, node: ViewNode): string[] {
  // the foundation lists its libraries in its details; it never opens on the map
  if (node.id === FOUNDATION_ID)
    return [`${node.size} ${node.size === 1 ? 'library' : plural('library')}`, 'click for the list']
  if (node.part < 0)
    return [
      `${counted(node.size, WHAT_IS_INSIDE[node.level])} inside`,
      node.collapsed ? 'click to open' : 'double-click to collapse',
    ]
  const links = connections(model, node.part)
  const mapNode = model.nodes[node.part]
  return [
    [links.uses.length + links.usedBy.length, 'link'],
    [mapNode.fields.length, 'field'],
    [mapNode.watchOuts.length, 'watch-out'],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, word]) => counted(n as number, word as string))
}

/** The summary the card shows: up to 170 characters, a longer one cut to 168 and an ellipsis. */
export const hoverSummary = (summary: string) =>
  summary.length > 170 ? `${summary.slice(0, 168)}…` : summary

/** The card's first line: what it is and the domain it belongs to. */
export function hoverKind(node: ViewNode, domain: string): string {
  if (node.level === 'root') return 'Centre'
  if (node.level === 'module') return 'Group'
  const kind = node.level === 'cluster' ? 'Area' : typeTag(node.type ?? node.kind)
  return domain ? `${kind} · ${domain}` : kind
}

/** The widest the card gets, in CSS pixels. */
export const CARD_MAX_WIDTH = 320

/** The room kept between the card and the window's edge, in CSS pixels. */
export const CARD_MARGIN = 8

/**
 * Where the card sits for a pointer at (`x`, `y`) in a window of `view`: 18 px to the right of the pointer, or
 * flipped to its left where it would run off the edge, its top 14 px below the pointer and at least 140 px above the
 * bottom. It is at most 320 px wide and the window less its margins, and always inside them.
 */
export function cardPlacement(
  { x, y }: { x: number; y: number },
  view: { width: number; height: number },
): ({ left: number } | { right: number }) & { top: number; maxWidth: number } {
  const maxWidth = Math.min(CARD_MAX_WIDTH, view.width - 2 * CARD_MARGIN)
  const top = Math.min(y + 14, view.height - 140)
  if (x + 18 + maxWidth <= view.width - CARD_MARGIN) return { left: x + 18, top, maxWidth }
  if (x - 18 - maxWidth >= CARD_MARGIN) return { right: view.width - x + 18, top, maxWidth }
  return { left: CARD_MARGIN, top, maxWidth }
}

/** The name of the domain a node belongs to, among the nodes drawn. */
export const domainOf = (nodes: readonly ViewNode[], node: ViewNode) =>
  nodes.find((n) => n.level === 'module' && n.module === node.module)?.label ?? ''
