import { cva } from 'class-variance-authority'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { formatDateBadge } from '@/platform/lib/formatDateTime'

/*
 * Every size is in `em` of the badge's own type size, so one size scales the whole badge: the type's
 * own size in the flow, and over a picture `--picture-badge-scale` (globals.css), which follows the
 * picture's width.
 */
const badgeVariants = cva('flex shrink-0 flex-col items-center justify-center', {
  variants: {
    size: {
      sm: 'size-[3.5em] rounded-[0.5em]',
      lg: 'size-[4em] rounded-[0.75em]',
    },
    placement: {
      inline: 'bg-surface text-base',
      picture:
        'absolute top-[0.75em] left-[0.75em] bg-card/95 text-[length:var(--picture-badge-scale)] shadow-lg backdrop-blur-sm',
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
  /** `sm` beside a title (the compact card), `lg` over a picture (the card's and the event page's) */
  size?: 'sm' | 'lg'
  /**
   * `inline` sits in the flow on a plain tile. `picture` sits over the top-left corner of a picture
   * whose box is placed (`relative`) and a size container (`@container`): it keeps the share of the
   * picture it has on the narrowest event card, never bigger than that card's badge, so it stays in
   * the corner an event's picture leaves empty for it (#1829).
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
      <span className="text-[0.75em] leading-none font-bold text-primary-strong uppercase">
        {month}
      </span>
      <span className={dayVariants({ size })}>{day}</span>
    </div>
  )
}
