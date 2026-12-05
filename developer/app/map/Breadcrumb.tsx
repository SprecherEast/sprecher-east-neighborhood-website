import * as Popover from '@radix-ui/react-popover'
import { ChevronRight, Ellipsis } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { GLASS_SURFACE } from '@/platform/ui/glassSurface'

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

/** The most steps the floating breadcrumb shows in full; past it the middle ones fold into one "…" menu. */
export const MAX_SHOWN_STEPS = 3

/**
 * The steps a breadcrumb shows and those it folds (the usual pattern for a long trail: Fluent UI's
 * `maxDisplayedItems`, Material's collapsed breadcrumbs): the first and the current step always shown in full,
 * the middle ones folded into one overflow menu once there are more than `max`.
 */
export function foldCrumbs<T>(steps: readonly T[], max = MAX_SHOWN_STEPS) {
  if (steps.length <= max || steps.length < 3)
    return { first: steps.slice(0, -1), folded: [] as T[], last: steps.at(-1) }
  return { first: steps.slice(0, 1), folded: steps.slice(1, -1), last: steps.at(-1) }
}

/**
 * Where the reader is: the root, the group, the area and the part in focus. A step shows that node's details and
 * frames the map. Floats along the top on a wide screen, where a long trail folds its middle steps into a "…" menu
 * (`foldCrumbs`), and sits in the controls on a phone, where its steps wrap.
 */
export function Breadcrumb({ m, placement }: { m: MapState; placement: 'floating' | 'inline' }) {
  const steps = crumbs(m)
  const floating = placement === 'floating'
  const { first, folded, last } = floating
    ? foldCrumbs(steps)
    : { first: steps.slice(0, -1), folded: [], last: steps.at(-1) }
  const go = (step: Step) => {
    if (step.id.startsWith('p')) return
    m.select(-1)
    m.setPicked(step.id)
    m.setDetailsOpen(true)
    m.view.current?.fit()
  }
  const stepButton = (step: Step, current: boolean) => (
    <Button
      variant="ghost"
      size="sm"
      className={cn(
        STEP,
        // the kit's button keeps its width; only the current step may give way, and only when nothing else can
        current ? 'min-w-0 shrink font-bold text-foreground' : 'shrink-0 text-muted-foreground',
      )}
      title={current ? step.label : undefined}
      onClick={() => go(step)}
    >
      <span className={current ? 'min-w-0 truncate' : undefined}>{step.label}</span>
    </Button>
  )
  const separator = (
    <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground/50" />
  )
  return (
    <nav
      data-map-overlay={floating ? '' : undefined}
      data-map-bare={floating ? '' : undefined}
      aria-label="Where you are on the map"
      // centred on the page, it stays clear of the wider of the two side panels on both sides
      style={floating ? { maxWidth: BREADCRUMB_MAX_WIDTH } : undefined}
      className={cn(
        floating &&
          'pointer-events-none absolute top-4 left-1/2 z-20 flex -translate-x-1/2 justify-center',
      )}
    >
      <ol
        data-map-overlay={floating ? '' : undefined}
        className={cn(
          'pointer-events-auto flex min-w-0 items-center gap-x-0.5 text-[12.5px]',
          // floating, one line that never wraps; inline in the phone's controls, steps wrap onto a second line
          floating ? 'flex-nowrap rounded-full px-3.5 py-[7px]' : 'flex-wrap',
        )}
      >
        {first.map((step, i) => (
          <li key={step.id} className="flex shrink-0 items-center">
            {i > 0 ? separator : null}
            {stepButton(step, false)}
          </li>
        ))}
        {folded.length > 0 ? (
          <li className="flex shrink-0 items-center">
            {separator}
            <FoldedSteps steps={folded} onPick={go} />
          </li>
        ) : null}
        {last ? (
          <li className="flex min-w-0 items-center" aria-current="location">
            {first.length > 0 ? separator : null}
            {stepButton(last, true)}
          </li>
        ) : null}
      </ol>
    </nav>
  )
}

/** The middle steps of a long trail behind one "…" button: a press opens them as a list, Escape or a pick closes it. */
function FoldedSteps({ steps, onPick }: { steps: Step[]; onPick: (step: Step) => void }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn(STEP, 'shrink-0 text-muted-foreground')}
          aria-label={`Show ${steps.length} more step${steps.length === 1 ? '' : 's'}: ${steps.map((s) => s.label).join(', ')}`}
        >
          <Ellipsis aria-hidden="true" />
        </Button>
      </Popover.Trigger>
      {/* kept inside the map's root, not portalled, so it takes the map's surface tokens */}
      <Popover.Content
        aria-label="More steps"
        align="center"
        sideOffset={8}
        className={cn('pointer-events-auto z-30 min-w-44 p-1.5', GLASS_SURFACE)}
      >
        <ul className="flex flex-col">
          {steps.map((step) => (
            <li key={step.id}>
              <Popover.Close asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(STEP, 'w-full justify-start text-foreground')}
                  onClick={() => onPick(step)}
                >
                  {step.label}
                </Button>
              </Popover.Close>
            </li>
          ))}
        </ul>
      </Popover.Content>
    </Popover.Root>
  )
}
