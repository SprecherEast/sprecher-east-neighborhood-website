import { ChevronRight, Ellipsis } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { PopoverMenu, PopoverMenuItem } from '@/platform/ui/dialogs/PopoverMenu.client'

import type { MapState } from './useMapState'
import { COARSE_TARGET } from './touch'
import { FOUNDATION_ID, FOUNDATION_LABEL, foundationOf } from './foundation'
import { partLabel } from './kinds'
import { crumbRows, useTight, type Step } from './crumbFold'
import { CONTROLS_REACH, DETAILS_REACH } from './panelFrame'
import { clusterId, moduleId, ROOT_ID } from './view'

const STEP = cn('h-auto min-h-8 px-2 py-1 text-[12.5px] whitespace-nowrap', COARSE_TARGET)

/** The way down to what is selected (or last opened): the root, its domain, its area, the part. */
export function crumbs(
  m: Pick<MapState, 'selected' | 'picked' | 'open' | 'clusters' | 'tree' | 'model'>,
): Step[] {
  const steps: Step[] = [{ id: ROOT_ID, label: m.tree.rootLabel }]
  const foundation = m.picked === FOUNDATION_ID
  const area =
    m.selected >= 0
      ? m.clusters.clusterOf[m.selected]
      : m.picked?.startsWith('c:')
        ? m.picked.slice(2)
        : foundation
          ? foundationOf(m.model).area
          : m.picked?.startsWith('f:')
            ? foldArea(m, m.picked)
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
  if (foundation) steps.push({ id: FOUNDATION_ID, label: FOUNDATION_LABEL })
  return steps
}

/** The area a folded group sits in, from the node it hangs from (named in its id, `f:<owner>|<kind>`). */
function foldArea(m: Pick<MapState, 'clusters' | 'tree'>, id: string): string {
  const owner = id.slice(2).split('|')[0]
  if (owner.startsWith('c:')) return owner.slice(2)
  if (owner.startsWith('p')) return m.clusters.clusterOf[Number(owner.slice(1))] ?? ''
  // a group folded onto its one area hangs its folds from the group
  return m.tree.domains.find((d) => `m:${d.key}` === owner)?.clusters[0] ?? ''
}

/** The floating breadcrumb's widest: the page less the reach of the wider side panel on each side (`panelFrame.ts`). */
export const BREADCRUMB_MAX_WIDTH = `calc(100% - ${2 * Math.max(CONTROLS_REACH, DETAILS_REACH)}px)`

/**
 * Where the reader is: the root, the group, the area and the part in focus. A step shows that node's details and
 * frames the map. Floats along the top on a wide screen, where a trail too long for its room folds its middle steps
 * into a "…" menu (`crumbRows`, `useTight`), and sits in the controls on a phone, where its steps wrap. The rows are
 * one keyed list, so a step keeps its button (and the focus) as the trail changes; a step picked from the menu takes
 * the focus once it is shown.
 */
export function Breadcrumb({ m, placement }: { m: MapState; placement: 'floating' | 'inline' }) {
  const steps = crumbs(m)
  const floating = placement === 'floating'
  const row = React.useRef<HTMLOListElement>(null)
  const trail = steps.map((s) => s.id).join('>')
  const tight = useTight(trail, steps.length, row, floating)
  const rows = crumbRows(steps, tight)
  // a step picked from the menu: focus goes to its button once it is drawn, not back to the "…" it came from
  const focusNext = React.useRef<string | null>(null)
  React.useEffect(() => {
    const id = focusNext.current
    if (!id) return
    focusNext.current = null
    const buttons = row.current?.querySelectorAll<HTMLElement>('[data-step]') ?? []
    ;[...buttons].find((b) => b.dataset.step === id)?.focus()
  }, [trail])
  const go = (step: Step) => {
    if (step.id.startsWith('p')) return
    m.select(-1)
    m.setPicked(step.id)
    m.setDetailsOpen(true)
    m.view.current?.fit()
  }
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
        ref={row}
        data-map-overlay={floating ? '' : undefined}
        className={cn(
          'pointer-events-auto flex min-w-0 items-center gap-x-0.5 text-[12.5px]',
          // floating, one line that never wraps; inline in the phone's controls, steps wrap onto a second line
          floating ? 'flex-nowrap rounded-full px-3.5 py-[7px]' : 'flex-wrap',
        )}
      >
        {rows.map((r, i) => {
          const current = i === rows.length - 1
          return (
            <li
              key={r.kind === 'fold' ? 'fold' : r.step.id}
              className={cn('flex items-center', current ? 'min-w-0' : 'shrink-0')}
              aria-current={current ? 'location' : undefined}
            >
              {i > 0 ? separator : null}
              {r.kind === 'fold' ? (
                <FoldedSteps
                  steps={r.steps}
                  onPick={(step) => {
                    focusNext.current = step.id
                    go(step)
                  }}
                  onCloseFocus={(event) => {
                    // the picked step takes the focus once it is drawn
                    if (focusNext.current) event.preventDefault()
                  }}
                />
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  data-step={r.step.id}
                  className={cn(
                    STEP,
                    // only the current step may give way, and only when even the folded trail has no room
                    current
                      ? 'min-w-0 shrink font-bold text-foreground'
                      : 'shrink-0 text-muted-foreground',
                  )}
                  title={current ? r.step.label : undefined}
                  onClick={() => go(r.step)}
                >
                  <span data-step-label="" className={current ? 'min-w-0 truncate' : undefined}>
                    {r.step.label}
                  </span>
                </Button>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** The middle steps of a long trail behind one "…" button, in the kit's popover list (`PopoverMenu`). */
function FoldedSteps({
  steps,
  onPick,
  onCloseFocus,
}: {
  steps: Step[]
  onPick: (step: Step) => void
  onCloseFocus: (event: Event) => void
}) {
  return (
    <PopoverMenu
      label="More steps"
      surface="glass"
      align="center"
      // kept inside the map's root, so it takes the map's surface tokens
      inPlace
      onCloseFocus={onCloseFocus}
      trigger={
        <Button
          variant="ghost"
          size="sm"
          className={cn(STEP, 'shrink-0 text-muted-foreground')}
          aria-label={`Show ${steps.length} more step${steps.length === 1 ? '' : 's'}: ${steps.map((s) => s.label).join(', ')}`}
        >
          <Ellipsis aria-hidden="true" />
        </Button>
      }
    >
      {steps.map((step) => (
        <PopoverMenuItem key={step.id}>
          <Button
            variant="ghost"
            size="sm"
            className={cn(STEP, 'w-full justify-start text-foreground')}
            onClick={() => onPick(step)}
          >
            {step.label}
          </Button>
        </PopoverMenuItem>
      ))}
    </PopoverMenu>
  )
}
