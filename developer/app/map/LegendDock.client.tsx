'use client'

import { ChevronDown, ChevronUp } from 'lucide-react'
import React, { useState } from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'

import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'
import { Legends, type LegendsProps } from './Legends.client'
import { COARSE_ICON } from './touch'

export type LegendDockProps = Omit<LegendsProps, 'layout'> & {
  /** Pixels from the map's left edge: clear of the controls panel when it is open */
  left: number
  /** Pixels from the map's right edge: clear of the details panel */
  right: number
}

/**
 * The legend along the bottom of a wide screen. It opens by itself when there is something to explain (a part in
 * focus, an open area) and folds to its title on the overview, where the areas are named on the map; the reader
 * can open or fold it, until what it explains changes.
 */
export function LegendDock({ left, right, ...legend }: LegendDockProps) {
  const scope = legend.vocabulary.scope
  const [chosen, setChosen] = useState<{ scope: string; open: boolean } | null>(null)
  const open = chosen?.scope === scope ? chosen.open : scope !== 'overview'
  const setOpen = (toggle: (was: boolean) => boolean) => setChosen({ scope, open: toggle(open) })
  return (
    <aside
      data-map-overlay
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
          className={cn(COARSE_ICON, open && 'absolute top-1.5 right-1.5')}
          aria-label={open ? 'Reduce the legend' : 'Show the legend'}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
        </Button>
      </div>
      {open ? (
        <div className="max-h-28 overflow-y-auto pr-8">
          <Legends {...legend} layout="compact" />
        </div>
      ) : null}
    </aside>
  )
}
