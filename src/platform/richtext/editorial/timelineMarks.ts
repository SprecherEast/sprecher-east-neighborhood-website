import type { LabelDays } from './timelineDates'
import { isSettled, type TimelineStatus } from './timelineStatus'

/**
 * What the page shows beside a milestone: the editor's own word, or what the calendar says (#2291).
 *
 * - `past`: its last day is over. Not `done`: a day that is over doesn't show that the thing happened.
 * - `begun`: it has started, and either nothing says when it ends ("After Jan 12") or something else
 *   comes before it does, so no word fits.
 */
export type TimelineMark = TimelineStatus | 'past' | 'begun'

/** What the rule needs of a milestone. */
export type Dated = { status: TimelineStatus; days: LabelDays | null }

/** What is known of one milestone without looking at the others; `null` while it is still to come. */
function ownMark({ status, days }: Dated, today: string): TimelineMark | null {
  if (isSettled(status)) return status
  if (days && days.until !== null && days.until < today) return 'past'
  // It may never happen, so it is never promised as the next thing
  if (status === 'conditional') return status
  return days && days.until === null && days.lookOn < today ? 'begun' : null
}

const isUnderWay = ({ days }: Dated, today: string) => days !== null && days.opens < today
const lastDay = (days: LabelDays) => days.until ?? days.lookOn

/**
 * The mark of every milestone on `today` (`YYYY-MM-DD` in the site's time zone), in the same order.
 * Of those still to come, the first is next and the others are later, except that one already under way
 * gives way to what comes before it ends. One with no readable date never becomes next by itself: it is
 * only when the editor said so.
 */
export function marksOn(entries: readonly Dated[], today: string): TimelineMark[] {
  const own = entries.map((entry) => ownMark(entry, today))
  const toCome = entries.filter((_, index) => own[index] === null)
  const givesWay = (entry: Dated) =>
    isUnderWay(entry, today) &&
    toCome.some(({ days }) => days && entry.days && lastDay(days) < lastDay(entry.days))
  const next = entries.findIndex(
    (entry, index) =>
      own[index] === null && (entry.days !== null || entry.status === 'next') && !givesWay(entry),
  )
  return entries.map((entry, index) => {
    if (index === next) return 'next'
    return own[index] ?? (isUnderWay(entry, today) ? 'begun' : 'later')
  })
}
