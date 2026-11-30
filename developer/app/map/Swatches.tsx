import type { CSSProperties } from 'react'

import { cn } from '@/platform/lib/cn'

import type { Dash, Shape, StyleToken } from './style'

const CLIP: Partial<Record<Shape, string>> = {
  hexagon: 'polygon(25% 5%, 75% 5%, 100% 50%, 75% 95%, 25% 95%, 0 50%)',
  octagon: 'polygon(30% 0, 70% 0, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0 70%, 0 30%)',
  diamond: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
  triangle: 'polygon(50% 5%, 100% 95%, 0 95%)',
}

/** A theme colour token as a CSS colour, so a swatch follows light and dark. */
export const tokenColour = (token: StyleToken) => `var(--${token})`

/** A node type's shape in its colour, as the canvas draws it (a theme colour, so it follows light and dark). */
export function ShapeSwatch({
  shape,
  token,
  className,
}: {
  shape: Shape
  token: StyleToken
  className?: string
}) {
  const colour = tokenColour(token)
  const style: CSSProperties =
    shape === 'ring' || shape === 'disc'
      ? {
          border: `3px solid ${colour}`,
          background: `radial-gradient(circle, ${colour} 0 32%, transparent 34%)`,
        }
      : { background: colour, clipPath: CLIP[shape] }
  return (
    <span
      aria-hidden="true"
      style={style}
      className={cn(
        'inline-block size-4 shrink-0',
        (shape === 'sphere' || shape === 'ring' || shape === 'disc') && 'rounded-full',
        shape === 'square' && 'rounded-[35%]',
        shape === 'tile' && 'rounded-[10%]',
        className,
      )}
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
  token: StyleToken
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
