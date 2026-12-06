import { ChevronRight, Triangle, X } from 'lucide-react'
import { cn } from '@/platform/lib/cn'

import type { KindToken } from './kinds'
import { swatchLine } from './lineSpec'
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
const stripe = (dash: readonly number[] | undefined, colour: string) =>
  dash
    ? `repeating-linear-gradient(90deg, ${colour} 0 ${dash[0]}px, transparent ${dash[0]}px ${dash[0] + dash[1]}px)`
    : colour

/**
 * A relationship layer's line as the canvas draws it: its colour, its dashes and its base thickness, all from the
 * line spec (`swatchLine`), in a 26 px wide swatch. It is never drawn with a width or dash of its own.
 */
export function StripeSwatch({
  layer,
  type,
  token,
  className,
}: {
  layer: string
  type: LineType
  token: KindToken
  className?: string
}) {
  const line = swatchLine(layer, type)
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex h-2 w-[26px] shrink-0 items-center', className)}
    >
      <span
        style={{ height: `${line.width}px`, background: stripe(line.dash, tokenColour(token)) }}
        className="block w-full rounded-full"
      />
    </span>
  )
}

/**
 * MOCKUP (#1708): the two architecture layers' samples, as the canvas draws them: a solid line with the cross on a
 * disc for To remove, a dashed line with an open head for To build, so neither tells itself apart by colour alone.
 */
export function LayerSwatch({
  type,
  token,
  head = 'open',
}: {
  type: LineType
  token: KindToken
  /** A planned line's head: open triangle (implements a port) or open stick (uses, binds) */
  head?: 'open' | 'stick'
}) {
  const colour = tokenColour(token)
  const line = swatchLine('', type)
  return (
    <span aria-hidden="true" className="relative inline-flex h-3 w-[26px] shrink-0 items-center">
      <span
        style={{ height: `${line.width}px`, background: stripe(line.dash, colour) }}
        className="block w-full rounded-full"
      />
      {type === 'violation' ? (
        <span
          style={{ borderColor: colour, color: colour }}
          className="absolute top-1/2 left-1/2 flex size-3 -translate-1/2 items-center justify-center rounded-full border-[1.5px] bg-card"
        >
          <X className="size-2" strokeWidth={4} />
        </span>
      ) : head === 'stick' ? (
        <ChevronRight
          style={{ color: colour }}
          className="absolute top-1/2 -right-1 size-3.5 -translate-y-1/2"
          strokeWidth={3}
        />
      ) : (
        <Triangle
          style={{ color: colour }}
          className="absolute top-1/2 right-0 size-2.5 -translate-y-1/2 rotate-90 fill-card"
          strokeWidth={3}
        />
      )}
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
