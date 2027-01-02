/**
 * What an editor says about a milestone, for the timeline block (#507). The page works out past,
 * next up and later from the date by itself (`timelineMarks.ts`, #2291), so an editor is needed for
 * what a calendar can't know.
 *
 * - `done`: it happened.
 * - `next`: the next thing on the calendar, the reader's "you are here".
 * - `conditional`: it happens only if something else does, and may never happen.
 * - `later`: expected further out.
 * - `cancelled`: it won't happen.
 * - `moved`: it got another date, which is a milestone of its own.
 */
export const TIMELINE_STATUSES = [
  'done',
  'next',
  'conditional',
  'later',
  'cancelled',
  'moved',
] as const

export type TimelineStatus = (typeof TIMELINE_STATUSES)[number]

/** The word a reader sees beside the milestone. */
export const TIMELINE_STATUS_LABELS: Record<TimelineStatus, string> = {
  done: 'Done',
  next: 'Next up',
  conditional: 'Depends',
  later: 'Later',
  cancelled: 'Cancelled',
  moved: 'Moved',
}

/** The choice an editor sees, with what each one means. */
export const TIMELINE_STATUS_OPTIONS = [
  { label: 'Done: it happened', value: 'done' },
  { label: 'Next up: updates itself when the date can be read', value: 'next' },
  { label: 'Depends: only happens if something else does', value: 'conditional' },
  { label: 'Later: updates itself when the date can be read', value: 'later' },
  { label: "Cancelled: it won't happen", value: 'cancelled' },
  { label: 'Moved: add the new date as its own milestone', value: 'moved' },
] satisfies { label: string; value: TimelineStatus }[]

/** What only a person can say, so the calendar never changes it: nothing is left to wait for */
const SETTLED = new Set<TimelineStatus>(['done', 'cancelled', 'moved'])

export const isSettled = (status: TimelineStatus): boolean => SETTLED.has(status)

export function isTimelineStatus(value: unknown): value is TimelineStatus {
  return (TIMELINE_STATUSES as readonly unknown[]).includes(value)
}

/** At most one milestone is "Next up": it is the reader's "you are here" */
export const NEXT_UP_MESSAGE = 'Mark only one milestone as "Next up".'

/** True when more than one of the statuses is `next` */
export const hasTooManyNextUp = (statuses: Iterable<unknown>): boolean =>
  [...statuses].filter((status) => status === 'next').length > 1
