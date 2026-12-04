import { cn } from '@/platform/lib/cn'

import type { KindToken } from './kinds'
import { DASHES } from './lineSpec'
import type { LineType } from './style'

/** A theme colour token as a CSS colour, so a swatch follows light and dark. */
export const tokenColour = (token: KindToken) => `var(--${token})`

/** A kind's colour as the map draws it: a small glossy sphere lit from the upper left. */
export function KindSwatch({ token, className }: { token: KindToken; className?: string }) {
  return <SphereSwatch colour={tokenColour(token)} className={className} />
}

/** A flat dot of `colour` with a soft glow of its own colour around it (a row in the details and the search). */
export function GlowDot({ colour, className }: { colour: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-glow-dot=""
      style={{ background: colour, boxShadow: `0 0 8px ${colour}` }}
      className={cn('inline-block size-2 shrink-0 rounded-full', className)}
    />
  )
}

/** A small glossy sphere in `colour` (a theme colour, or one worked out from the theme, like an area's). */
export function SphereSwatch({ colour, className }: { colour: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{
        background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${colour} 40%, var(--card)), ${colour} 65%)`,
      }}
      className={cn('inline-block size-3.5 shrink-0 rounded-full', className)}
    />
  )
}

/** A line's dashes as a stripe of `colour` along its swatch, or the colour alone for a solid line. */
const stripe = (type: LineType, colour: string) => {
  const dash = DASHES[type]
  return dash
    ? `repeating-linear-gradient(90deg, ${colour} 0 ${dash[0]}px, transparent ${dash[0]}px ${dash[0] + dash[1]}px)`
    : colour
}

/** A relationship layer's line as the canvas draws it: its colour and its dashes, in a 26 x 8 px swatch. */
export function StripeSwatch({
  type,
  token,
  className,
}: {
  type: LineType
  token: KindToken
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex h-2 w-[26px] shrink-0 items-center', className)}
    >
      <span
        style={{ background: stripe(type, tokenColour(token)) }}
        className="block h-0.5 w-full rounded-full"
      />
    </span>
  )
}

/** The page's small mark: three overlapping dots in theme colours, like a cluster on the map. */
export function LogoMark() {
  const dot = 'absolute size-2.5 rounded-full ring-2 ring-card'
  return (
    <span aria-hidden="true" className="relative inline-block size-5 shrink-0">
      <span className={cn(dot, 'top-0 left-1')} style={{ background: tokenColour('chart-1') }} />
      <span className={cn(dot, 'bottom-0 left-0')} style={{ background: tokenColour('chart-2') }} />
      <span
        className={cn(dot, 'right-0 bottom-0.5')}
        style={{ background: tokenColour('chart-3') }}
      />
    </span>
  )
}
