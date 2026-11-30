import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'

import type { MapModel } from './model'

/** Where the selected part sits, from the root down, along the top of a wide screen; each step selects that part. */
export function Breadcrumb({
  model,
  chain,
  onSelect,
}: {
  model: MapModel
  /** The selected part and the groups above it, the root first */
  chain: readonly number[]
  onSelect: (node: number) => void
}) {
  if (chain.length === 0) return null
  return (
    <nav
      aria-label="Where the selected part sits"
      className="pointer-events-none absolute top-3 left-1/2 z-20 hidden max-w-[calc(100%-46rem)] -translate-x-1/2 xl:block"
    >
      <ol
        className={cn(
          'pointer-events-auto flex flex-nowrap items-center gap-x-1 overflow-hidden rounded-full px-3 py-1 text-xs',
          GLASS,
        )}
      >
        {chain.map((at, i) => (
          <li key={at} className="flex items-center gap-1">
            {i > 0 ? (
              <span aria-hidden="true" className="text-muted-foreground">
                /
              </span>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="h-auto min-h-0 px-1.5 py-0.5 text-xs lg:min-h-0"
              aria-current={i === chain.length - 1 ? 'location' : undefined}
              onClick={() => onSelect(at)}
            >
              {model.nodes[at].name}
            </Button>
          </li>
        ))}
      </ol>
    </nav>
  )
}
