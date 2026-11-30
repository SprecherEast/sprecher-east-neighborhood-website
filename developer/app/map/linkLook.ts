import type { Focus } from './focus'
import { mixColours, withAlpha, type Palette } from './palette'
import type { Styles } from './style'
import type { ViewLink } from './view'

/** How lines look at a moment: lit around the focus, quiet at rest, nearly gone behind a focus. */
export type LinkLookInput = {
  palette: Palette
  styles: Styles
  focus: Focus | null
  /** The travelling light runs (motion allowed, and the reader has been active lately) */
  particles: boolean
  /** The domains' colours, by `ViewNode.tone`: a line of the drill-down takes the colour of what it opens */
  areas?: readonly string[]
}

/** Particles cross a line in about four seconds at sixty frames a second: calm enough to follow. */
export const PARTICLE_SPEED = 0.004

const layerColour = (link: ViewLink, input: LinkLookInput) => {
  if (link.tree && input.areas?.length && typeof link.target !== 'string')
    return input.areas[link.target.tone % input.areas.length]
  return input.palette.tokens[input.styles.layers[link.layer]?.token ?? 'primary']
}

/** How thick a line of the drill-down is: thickest from the root, thinnest to a part. */
const TREE_WIDTH = { root: 2.6, module: 1.8, cluster: 0.7, part: 1 }

/** A line of the drill-down from an area to one of its parts: always quiet, so an open area is not a fan of lines. */
const toPart = (link: ViewLink) =>
  link.tree === true && typeof link.source !== 'string' && link.source.level === 'cluster'

const isLit = (link: ViewLink, focus: Focus | null) =>
  !toPart(link) && (focus?.links.has(link.key) ?? false)

/** The line's colour: its layer's (a line of the drill-down, its domain's), strong when lit, quieter at rest, dim behind a focus. */
export function linkColour(link: ViewLink, input: LinkLookInput): string {
  const colour = layerColour(link, input)
  if (isLit(link, input.focus)) return colour
  // the drill-down's own lines stay bright; behind a focus the context stays visible, dim
  if (toPart(link)) return withAlpha(colour, 0.3)
  if (link.tree) return withAlpha(colour, input.focus ? 0.2 : 0.85)
  return withAlpha(colour, input.focus ? 0.1 : 0.38)
}

/**
 * Thicker for the more relationships it stands for, and thicker again when lit; a line of the drill-down by the
 * level it opens from.
 */
export function linkWidth(link: ViewLink, focus: Focus | null): number {
  const from = typeof link.source === 'string' ? null : link.source.level
  const base = link.tree ? TREE_WIDTH[from ?? 'part'] : 0.6 + 0.45 * Math.log2(1 + link.count)
  return isLit(link, focus) ? base * 1.9 : base
}

/** Light travels only along the lit lines, from the part that depends to what it depends on. */
export function linkParticles(link: ViewLink, input: LinkLookInput): number {
  if (!input.particles || !isLit(link, input.focus)) return 0
  return Math.min(4, 2 + Math.floor(Math.log2(link.count)))
}

/** An arrowhead shows the direction on a lit line only while no light travels on it (reduced motion, or at rest). */
export function linkArrow(link: ViewLink, input: LinkLookInput): number {
  return isLit(link, input.focus) && !input.particles ? 5 : 0
}

/**
 * The travelling light: the layer's colour, lifted toward the page's light in dark mode, deepened toward the text
 * colour in light mode, so it reads on the line either way.
 */
export function particleColour(link: ViewLink, input: LinkLookInput): string {
  const { palette } = input
  return palette.dark
    ? mixColours(layerColour(link, input), palette.highlight, 0.45)
    : mixColours(layerColour(link, input), palette.foreground, 0.35)
}
