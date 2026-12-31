/*
 * The decision record kept on a suggested item (#1870): what was decided about it for staff, one
 * decision per line, newest last. `ReviewState.publishDecision` is this record, so every store,
 * the fake and the suite read and write it the same way.
 */

/** Adds a decision to a record, on a line of its own. */
export const appendDecision = (previous: string | null | undefined, decision: string): string =>
  previous?.trim() ? `${previous.trimEnd()}\n${decision}` : decision

/** The newest decision in a record: its last line, or an empty string when there is none. */
export const lastDecision = (record: string | null | undefined): string =>
  (record ?? '').trimEnd().split('\n').at(-1) ?? ''

/**
 * The line every store records when a publish that named a version put another one live and the
 * item is taken back at once (`ReviewDesk.confirmLive`, #1976): fixed words, for staff.
 */
export const TAKEN_BACK_UNREVIEWED =
  'Taken back at once: a save landed while it was published, so another version than the one reviewed went live.'
