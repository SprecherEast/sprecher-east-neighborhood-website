import { ChevronRight, X } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'

import type { MapState } from './useMapState'
import { COARSE_ICON, COARSE_TARGET } from './touch'

const STEP = cn('h-auto min-h-8 shrink-0 px-2 py-1 text-xs whitespace-nowrap', COARSE_TARGET)

/**
 * Where the reader is: all areas, the open area, the part in focus. "All areas" closes every open area; the
 * area's own step leaves the part and frames the area; its close button folds it back into one node. Floats
 * along the top on a wide screen and sits in the controls on a phone.
 */
export function Breadcrumb({ m, placement }: { m: MapState; placement: 'floating' | 'inline' }) {
  const part = m.selected
  const lastOpen = [...m.open].at(-1)
  const key = part >= 0 ? m.clusters.clusterOf[part] : lastOpen
  const cluster = key ? m.clusters.byKey.get(key) : undefined
  if (!cluster && part < 0) return null
  return (
    <nav
      data-map-overlay={placement === 'floating' ? '' : undefined}
      aria-label="Where you are on the map"
      className={cn(
        placement === 'floating' &&
          'pointer-events-none absolute top-3 left-1/2 z-20 max-w-[calc(100%-50rem)] min-w-80 -translate-x-1/2',
      )}
    >
      <ol
        className={cn(
          'pointer-events-auto flex min-w-0 flex-nowrap items-center gap-x-0.5 overflow-hidden text-xs',
          placement === 'floating' && cn('rounded-full px-2 py-1', GLASS),
        )}
      >
        <li>
          <Button variant="ghost" size="sm" className={STEP} onClick={m.closeAll}>
            All areas
          </Button>
        </li>
        {cluster ? (
          <li className="flex min-w-0 items-center">
            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <Button
              variant="ghost"
              size="sm"
              className={cn(STEP, 'min-w-0 truncate')}
              aria-current={part < 0 ? 'location' : undefined}
              onClick={() => {
                m.select(-1)
                m.view.current?.frameCluster(cluster.key)
              }}
            >
              {cluster.label}
            </Button>
            {m.open.has(cluster.key) ? (
              <Button
                variant="ghost"
                size="icon-sm"
                className={COARSE_ICON}
                aria-label={`Close ${cluster.label}`}
                onClick={() => {
                  m.select(-1)
                  m.toggleCluster(cluster.key)
                }}
              >
                <X aria-hidden="true" />
              </Button>
            ) : null}
          </li>
        ) : null}
        {part >= 0 ? (
          <li className="flex min-w-0 items-center" aria-current="location">
            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate px-2 font-semibold">{m.model.nodes[part].name}</span>
          </li>
        ) : null}
      </ol>
    </nav>
  )
}
