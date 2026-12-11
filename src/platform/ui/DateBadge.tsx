import { cva } from 'class-variance-authority'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { formatDateBadge } from '@/platform/lib/formatDateTime'

/*
 * Every size is in `em` of the badge's own type size, so one size scales the whole badge: the type's
 * own size in the flow, and over a picture `--picture-badge-scale` (globals.css), which follows the
 * picture's width.
 */
const badgeVariants = cva('flex size-[3.5em] shrink-0 flex-col items-center justify-center', {
  variants: {
    size: {
      sm: 'rounded-lg',
      lg: 'rounded-xl',
    },
    placement: {
      inline: 'bg-surface text-base',
      // 0.5em in and a 3.5em tile: 4em from the corner, and the small shadow's few pixels, which
      // `--picture-badge-scale` counts (#1840). Its month stays at the smallest label size (12px),
      // so on a picture narrower than 20rem the tile is too small to hold it with room around it,
      // and the badge isn't drawn: the date is written out beside it.
      picture:
        'absolute top-[0.5em] left-[0.5em] bg-card/95 text-[length:var(--picture-badge-scale)] shadow-sm backdrop-blur-sm @max-xs:hidden',
    },
  },
  defaultVariants: { size: 'sm', placement: 'inline' },
})

const dayVariants = cva('leading-tight font-bold text-foreground', {
  variants: { size: { sm: 'text-[1.125em]', lg: 'text-[1.5em]' } },
  defaultVariants: { size: 'sm' },
})

export type DateBadgeProps = {
  /** The day, as the event's date is stored */
  date: string
  /** `sm` beside a title (the compact card), `lg` over a picture (the card's and the event page's):
   * one tile, with a larger day at `lg` */
  size?: 'sm' | 'lg'
  /**
   * `inline` sits in the flow on a plain tile. `picture` sits over the top-left corner of a picture
   * whose box is placed (`relative`) and a size container (`@container`): its size follows the
   * picture's width (`--picture-badge-scale`), so it stays in the corner every event's drawing
   * leaves empty, is never bigger than the card's badge (#1829), and isn't drawn on a picture too
   * small for its month to be read (narrower than 20rem, #1840).
   */
  placement?: 'inline' | 'picture'
  className?: string
}

/**
 * An event's day as a calendar tile, the month over the day (#1829). It is decoration: the date is
 * always written out in words beside it (the card's date line, the page's "When"), so it is hidden
 * from assistive technology.
 */
export function DateBadge({ date, size = 'sm', placement = 'inline', className }: DateBadgeProps) {
  const { month, day } = formatDateBadge(date)

  return (
    <div aria-hidden="true" className={cn(badgeVariants({ size, placement }), className)}>
      {/* The site's smallest label size, whatever the tile's size, so the month stays readable (#1840) */}
      <span className="text-xs leading-none font-bold text-primary-strong uppercase">{month}</span>
      <span className={dayVariants({ size })}>{day}</span>
    </div>
  )
}
