/**
 * How long the run log keeps a run (#1698): the owner's decision (2026-12-04) is a rolling 90
 * days, except for a run that led to something published, which is kept for good, so any published
 * item can be traced back to the run, and the report, it came from. Plain rules, with no CMS
 * types: the CMS adapter (`cms/runRetention.ts`) reads the facts and maps them to these shapes.
 */

/** How many days a run is kept when nothing it led to is published. */
export const RUN_KEEP_DAYS = 90

const DAY_MS = 24 * 60 * 60 * 1000

/** A run as the rule reads it: its record id, its own run id and when the site stored it. */
export type StoredRun = { id: number; runId: string; storedAt: string }

/**
 * One item a run led to: a suggestion it made, or an existing item one of its reports pointed at,
 * and whether that item is published right now.
 */
export type RunOutcome = { runId: string; published: boolean }

/** The moment before which a run is old enough to delete, as an ISO date. */
export const runCutoff = (now: number): string =>
  new Date(now - RUN_KEEP_DAYS * DAY_MS).toISOString()

/** The run ids behind at least one published item: these runs are kept whatever their age. */
export const runsBehindPublished = (outcomes: readonly RunOutcome[]): Set<string> =>
  new Set(outcomes.filter((outcome) => outcome.published).map((outcome) => outcome.runId))

/**
 * The runs to delete now: stored before the cutoff, and behind no published item. The site's own
 * storing time decides the age, never a date the agent wrote. A date that can't be read keeps the
 * run, since a deletion can't be undone.
 */
export function toExpiredRunIds(
  runs: readonly StoredRun[],
  outcomes: readonly RunOutcome[],
  now: number,
): number[] {
  const cutoff = Date.parse(runCutoff(now))
  const kept = runsBehindPublished(outcomes)
  return runs
    .filter((run) => {
      const storedAt = Date.parse(run.storedAt)
      return !Number.isNaN(storedAt) && storedAt < cutoff && !kept.has(run.runId)
    })
    .map((run) => run.id)
}
