/** How opaque the card colour is under the glass; the contrast test checks text at this strength */
export const GLASS_CARD_ALPHA = 0.88

/**
 * The frosted surface for a panel that floats over busy, moving content in the page's own colours (#1463): the
 * theme's card colour, translucent over a blurred and slightly saturated backdrop, a hairline border and a soft
 * deep shadow; its text is the card's text, so it follows light, dark and every theme. It turns solid where the
 * browser cannot blur or the reader asked for less transparency. Shape (radius, padding) is the caller's.
 *
 * `GlassPanel` is the other glass: light text on a dark layer, for text over a photo.
 */
export const GLASS_SURFACE = [
  'border border-border/60 bg-card/88 text-card-foreground shadow-xl backdrop-blur-xl backdrop-saturate-150',
  'supports-[not(backdrop-filter:blur(1px))]:bg-card',
  '[@media(prefers-reduced-transparency:reduce)]:bg-card [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none',
].join(' ')
