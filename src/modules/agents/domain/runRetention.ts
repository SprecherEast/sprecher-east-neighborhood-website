import type { ItemId } from '@/platform/lib'

/**
 * How long the run log keeps a run (#1698): the owner's decision (2026-12-04) is a rolling 90
 * days, except for a run that led to something published (a keeper), which is kept for good, so
 * any published item can be traced back to the run, and the report, it came from. Plain rules, with no CMS
 * types: the use cases in `application/runs/` read the facts through the run log port and the
 * areas' published reads, in these shapes, and apply them (#1931).
 */

/** How many days a run is kept when nothing it led to is published. */
export const RUN_KEEP_DAYS = 90

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * A run as the rule reads it: its record id, its own run id, when the site stored it, and whether
 * it is already marked a keeper (an item behind it was published at some point).
 */
export type StoredRun = { id: ItemId; runId: string; storedAt: string; isKeeper?: boolean }

/** An event or a post, named so a person can find it. */
export type ItemRef = { collection: string; id: ItemId; title: string }

/**
 * The kinds of item the run log reads what is published of, in its order, fixed here rather than
 * taken from the object of reads it is handed, so a wider object can't widen what is read (#1874).
 * Events come first, as the run log always listed them, so a run's keeper text names its items in
 * the same order.
 */
export const PUBLISHED_TYPES = ['events', 'posts'] as const

/** A kind of item the run log reads what is published of. */
export type PublishedType = (typeof PUBLISHED_TYPES)[number]

/**
 * One item a run led to, and whether that item is published right now: a suggestion it made, an
 * item published with this run named as the run it was reviewed from, or an existing item one of
 * its reports pointed at.
 */
export type RunOutcome = { runId: string; published: boolean; item?: ItemRef }

/** What the run log shows about a run the rule keeps: whether it is a keeper, and for what. */
export type KeeperMark = { isKeeper: boolean; keptFor: string | null }

/** The moment before which a run is old enough to delete, as an ISO date. */
export const runCutoff = (now: number): string =>
  new Date(now - RUN_KEEP_DAYS * DAY_MS).toISOString()

/**
 * The published items behind each run, by run id: the one place that decides what keeps a run.
 * An item reached two ways is listed once.
 */
export function publishedItemsByRun(outcomes: readonly RunOutcome[]): Map<string, ItemRef[]> {
  const byRun = new Map<string, ItemRef[]>()
  for (const { runId, published, item } of outcomes) {
    if (!published) continue
    const items = byRun.get(runId) ?? []
    const seen = item && items.some((i) => i.collection === item.collection && i.id === item.id)
    if (item && !seen) items.push(item)
    byRun.set(runId, items)
  }
  return byRun
}

/** The run ids behind at least one published item: these runs are kept whatever their age. */
export const runsBehindPublished = (outcomes: readonly RunOutcome[]): Set<string> =>
  new Set(publishedItemsByRun(outcomes).keys())

/**
 * How the run log marks a run, from the same rule: a keeper when a published item is behind it
 * now, with those items listed one per line.
 */
export function keeperMark(runId: string, outcomes: readonly RunOutcome[]): KeeperMark {
  const items = publishedItemsByRun(outcomes).get(runId)
  if (!items) return { isKeeper: false, keptFor: null }
  const lines = items.map((item) => `${item.collection} ${item.id}: ${item.title}`)
  return { isKeeper: true, keptFor: lines.length > 0 ? lines.join('\n') : null }
}

/**
 * The runs to delete now: stored before the cutoff, never marked a keeper, and behind no
 * published item. Once an item behind a run has been published, the run stays a keeper, even when
 * the item is later unpublished, trashed or deleted (the owner's decision of 2026-12-04). A run
 * stored before links were recorded (`linksRecordedSince`: when the site started recording what
 * runs lead to) is never deleted, since nothing can show what it led to; when that moment is
 * unknown, nothing is deleted. The site's own
 * storing time decides the age, never a date the agent wrote. A date that can't be read keeps the
 * run, since a deletion can't be undone.
 */
export function toExpiredRunIds(
  runs: readonly StoredRun[],
  outcomes: readonly RunOutcome[],
  now: number,
  linksRecordedSince: string | null,
): ItemId[] {
  const linkedSince = linksRecordedSince === null ? NaN : Date.parse(linksRecordedSince)
  if (Number.isNaN(linkedSince)) return []
  const cutoff = Date.parse(runCutoff(now))
  const kept = runsBehindPublished(outcomes)
  return runs
    .filter((run) => {
      const storedAt = Date.parse(run.storedAt)
      if (Number.isNaN(storedAt) || storedAt < linkedSince) return false
      return storedAt < cutoff && !run.isKeeper && !kept.has(run.runId)
    })
    .map((run) => run.id)
}

/**
 * The mark to store: once a keeper, always a keeper, and every item ever listed stays listed, so
 * the mark records that an item behind the run was published, whatever happens to it later. An
 * item named again with a new title is listed once, with the latest title.
 */
export function stickyMark(stored: KeeperMark, fresh: KeeperMark): KeeperMark {
  const lines = (text: string | null) => (text ? text.split('\n') : [])
  const key = (line: string) => line.slice(0, line.indexOf(':'))
  const merged = new Map<string, string>()
  for (const line of [...lines(stored.keptFor), ...lines(fresh.keptFor)])
    merged.set(key(line), line)
  return {
    isKeeper: stored.isKeeper || fresh.isKeeper,
    keptFor: merged.size > 0 ? [...merged.values()].join('\n') : null,
  }
}
