'use client'

import { ChevronDown, ChevronUp } from 'lucide-react'
import React, { useState } from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'

import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'
import { Legends, type LegendsProps } from './Legends.client'

export type LegendDockProps = Omit<LegendsProps, 'layout'> & {
  /** Pixels from the map's left edge: clear of the controls panel when it is open */
  left: number
  /** Pixels from the map's right edge: clear of the overview map */
  right: number
}

/** The legend along the bottom of a wide screen, between the controls and the overview; it can be reduced to its title. */
export function LegendDock({ left, right, ...legend }: LegendDockProps) {
  const [open, setOpen] = useState(true)
  return (
    <aside
      aria-label="Legend"
      style={{ left, maxWidth: `calc(100% - ${left + right}px)` }}
      className={cn(
        'absolute bottom-11 z-20 rounded-2xl',
        GLASS,
        open ? 'px-4 pt-2 pb-3' : 'px-2 py-1',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        {open ? null : (
          <span className="pl-2 text-xs font-medium text-muted-foreground">Legend</span>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(open && 'absolute top-1.5 right-1.5')}
          aria-label={open ? 'Reduce the legend' : 'Show the legend'}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
        </Button>
      </div>
      {open ? (
        <div className="pr-8">
          <Legends {...legend} layout="row" />
        </div>
      ) : null}
    </aside>
  )
}
