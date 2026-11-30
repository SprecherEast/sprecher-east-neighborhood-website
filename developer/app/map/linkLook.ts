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
}

/** Particles cross a line in about four seconds at sixty frames a second: calm enough to follow. */
export const PARTICLE_SPEED = 0.004

const layerColour = (link: ViewLink, input: LinkLookInput) =>
  input.palette.tokens[input.styles.layers[link.layer]?.token ?? 'primary']

const isLit = (link: ViewLink, focus: Focus | null) => focus?.links.has(link.key) ?? false

/** The line's colour: its layer's, strong when lit, faint at rest, nearly gone behind a focus. */
export function linkColour(link: ViewLink, input: LinkLookInput): string {
  const colour = layerColour(link, input)
  if (isLit(link, input.focus)) return colour
  return withAlpha(colour, input.focus ? 0.05 : input.palette.dark ? 0.22 : 0.3)
}

/** Thicker for the more relationships it stands for, and thicker again when lit. */
export function linkWidth(link: ViewLink, focus: Focus | null): number {
  const base = 0.6 + 0.45 * Math.log2(1 + link.count)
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

/** The travelling light: the layer's colour, lifted toward the page's light so it reads on the line. */
export function particleColour(link: ViewLink, input: LinkLookInput): string {
  return mixColours(layerColour(link, input), input.palette.highlight, 0.45)
}
