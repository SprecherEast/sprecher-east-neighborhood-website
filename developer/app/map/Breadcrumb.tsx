import { ChevronRight } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'

import type { MapState } from './useMapState'
import { COARSE_TARGET } from './touch'
import { partLabel } from './kinds'
import { CONTROLS_REACH, DETAILS_REACH } from './panelFrame'
import { clusterId, moduleId, ROOT_ID } from './view'

const STEP = cn('h-auto min-h-8 px-2 py-1 text-[12.5px] whitespace-nowrap', COARSE_TARGET)

type Step = { id: string; label: string }

/** The way down to what is selected (or last opened): the root, its domain, its area, the part. */
export function crumbs(
  m: Pick<MapState, 'selected' | 'picked' | 'open' | 'clusters' | 'tree' | 'model'>,
): Step[] {
  const steps: Step[] = [{ id: ROOT_ID, label: m.tree.rootLabel }]
  const area =
    m.selected >= 0
      ? m.clusters.clusterOf[m.selected]
      : m.picked?.startsWith('c:')
        ? m.picked.slice(2)
        : m.picked
          ? ''
          : ([...m.open].at(-1) ?? '')
  const domainKey = m.picked?.startsWith('m:')
    ? m.picked.slice(2)
    : (m.tree.domainOf.get(area) ?? '')
  const domain = m.tree.domains.find((d) => d.key === domainKey)
  if (domain) steps.push({ id: moduleId(domain.key), label: domain.label })
  const cluster = m.clusters.byKey.get(area)
  // an area the map folds away has no node of its own to step to
  if (cluster && !m.tree.folded.has(area) && !m.tree.lifted.has(area))
    steps.push({ id: clusterId(cluster.key), label: cluster.label })
  // an area's own part is the area, already the last step
  if (m.selected >= 0 && m.tree.areaPart.get(area) !== m.selected)
    steps.push({
      id: `p${m.selected}`,
      label: partLabel(m.model.nodes[m.selected], cluster?.label ?? ''),
    })
  return steps
}

/** The floating breadcrumb's widest: the page less the reach of the wider side panel on each side (`panelFrame.ts`). */
export const BREADCRUMB_MAX_WIDTH = `calc(100% - ${2 * Math.max(CONTROLS_REACH, DETAILS_REACH)}px)`

/**
 * Where the reader is: the root, the group, the area and the part in focus. A step shows that node's details and
 * frames the map. Floats along the top on a wide screen and sits in the controls on a phone.
 */
export function Breadcrumb({ m, placement }: { m: MapState; placement: 'floating' | 'inline' }) {
  const steps = crumbs(m)
  return (
    <nav
      data-map-overlay={placement === 'floating' ? '' : undefined}
      data-map-bare={placement === 'floating' ? '' : undefined}
      aria-label="Where you are on the map"
      // centred on the page, it stays clear of the wider of the two side panels on both sides
      style={placement === 'floating' ? { maxWidth: BREADCRUMB_MAX_WIDTH } : undefined}
      className={cn(
        placement === 'floating' &&
          'pointer-events-none absolute top-4 left-1/2 z-20 flex -translate-x-1/2 justify-center',
      )}
    >
      <ol
        data-map-overlay={placement === 'floating' ? '' : undefined}
        className={cn(
          'pointer-events-auto flex min-w-0 items-center gap-x-0.5 text-[12.5px]',
          // floating, one line that never wraps; inline in the phone's controls, steps wrap onto a second line
          placement === 'floating'
            ? 'flex-nowrap overflow-hidden rounded-full px-3.5 py-[7px]'
            : 'flex-wrap',
        )}
      >
        {steps.map((step, i) => {
          const last = i === steps.length - 1
          return (
            <li
              key={step.id}
              // in a tight row the earlier steps give way first, so where you are stays readable
              className={cn('flex min-w-0 items-center', last ? 'shrink-[0.25]' : 'shrink')}
              aria-current={last ? 'location' : undefined}
            >
              {i > 0 ? (
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground/50"
                />
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                className={cn(
                  STEP,
                  // the kit's button keeps its width; a step shrinks and cuts its name with an ellipsis
                  'min-w-0 shrink',
                  last ? 'font-bold text-foreground' : 'text-muted-foreground',
                )}
                onClick={() => {
                  if (step.id.startsWith('p')) return
                  m.select(-1)
                  m.setPicked(step.id)
                  m.setDetailsOpen(true)
                  m.view.current?.fit()
                }}
              >
                <span className="min-w-0 truncate">{step.label}</span>
              </Button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
