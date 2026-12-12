import React from 'react'

/** One step of the way down: the node it shows, by its view id, and its name. */
export type Step = { id: string; label: string }

/** Where the floating breadcrumb cannot measure its room, the most steps it shows in full before it folds. */
export const MAX_SHOWN_STEPS = 3

/** A row of the breadcrumb: a step, or the "…" button that holds the folded ones. */
export type CrumbRow = { kind: 'step'; step: Step } | { kind: 'fold'; steps: Step[] }

/**
 * The rows a breadcrumb shows: every step, or, when it is `tight`, the first and the current step in full and the
 * middle ones folded into one "…" row (the usual pattern for a long trail: Fluent UI's overflow, Material's collapsed
 * breadcrumbs). A trail of two steps never folds.
 */
export function crumbRows(steps: readonly Step[], tight: boolean): CrumbRow[] {
  const rows = steps.map((step): CrumbRow => ({ kind: 'step', step }))
  if (!tight || steps.length < 3) return rows
  return [rows[0], { kind: 'fold', steps: steps.slice(1, -1) }, rows[rows.length - 1]]
}

/** Whether a row of steps runs out of room: the row itself, or a step's name cut short. */
export function overflows(row: HTMLElement): boolean {
  if (row.scrollWidth > row.clientWidth + 1) return true
  return [...row.querySelectorAll<HTMLElement>('[data-step-label]')].some(
    (label) => label.scrollWidth > label.clientWidth + 1,
  )
}

/**
 * Whether the floating breadcrumb folds: only when the whole trail does not fit its room, measured before it is
 * painted and again whenever the trail or the room changes; where nothing can be measured, past `MAX_SHOWN_STEPS`.
 */
export function useTight(
  trail: string,
  count: number,
  row: React.RefObject<HTMLOListElement | null>,
  on: boolean,
) {
  const measurable = typeof ResizeObserver !== 'undefined'
  const [tight, setTight] = React.useState(false)
  const [room, setRoom] = React.useState(0)
  // a new trail or a new room starts unfolded, and is measured again
  React.useLayoutEffect(() => setTight(false), [trail, room])
  React.useLayoutEffect(() => {
    if (on && measurable && !tight && row.current && overflows(row.current)) setTight(true)
  }, [on, measurable, tight, row, trail, room])
  React.useEffect(() => {
    const holder = row.current?.closest('nav')?.parentElement
    if (!on || !measurable || !holder) return
    const observer = new ResizeObserver(() => setRoom(holder.clientWidth))
    observer.observe(holder)
    return () => observer.disconnect()
  }, [on, measurable, row])
  if (!on) return false
  return measurable ? tight : count > MAX_SHOWN_STEPS
}
