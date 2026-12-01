import { cn } from '@/platform/lib/cn'

import type { KindToken } from './kinds'
import type { Dash } from './style'

/** A theme colour token as a CSS colour, so a swatch follows light and dark. */
export const tokenColour = (token: KindToken) => `var(--${token})`

/** A kind's colour as the map draws it: a small glossy sphere lit from the upper left. */
export function KindSwatch({ token, className }: { token: KindToken; className?: string }) {
  return <SphereSwatch colour={tokenColour(token)} className={className} />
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

const STRIPE: Record<Dash, (colour: string) => string> = {
  solid: (c) => c,
  long: (c) => `repeating-linear-gradient(90deg, ${c} 0 8px, transparent 8px 13px)`,
  dots: (c) => `repeating-linear-gradient(90deg, ${c} 0 2px, transparent 2px 5px)`,
}

/** A relationship layer's line as the canvas draws it: its colour and its solid, dashed or dotted stripe. */
export function StripeSwatch({
  dash,
  token,
  className,
}: {
  dash: Dash
  token: KindToken
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      style={{ background: STRIPE[dash](tokenColour(token)) }}
      className={cn('inline-block h-0.5 w-7 shrink-0 rounded-full', className)}
    />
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
