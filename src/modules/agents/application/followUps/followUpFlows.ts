import type { PublishedTimeline } from '@/platform/lib/publishedTimeline'

import type { Caller } from '../../domain/caller'
import type {
  FollowUpEntry,
  FollowUpFlows,
  FollowUpRefusal,
  FollowUpStore,
  FollowUpUpkeep,
  SavedFollowUp,
} from '../../domain/followUpPorts'
import {
  followUpsOfTimelines,
  listFollowUps,
  planTimelineSync,
  sameFollowUpKey,
} from '../../domain/followUps'

/*
 * The follow-ups list's use cases (#2284), bound by `cms.ts` to one request's store and the site's
 * own day. The tools' two need the `suggest` scope, checked here as well as at the edge.
 */

/** The time of a call: the moment, and the day it is in the neighborhood. */
export type FollowUpClock = () => { now: Date; today: string }

const maySave = (caller: Caller | null): boolean => caller?.scopes.includes('suggest') ?? false

/** The first entry the save can't keep, and why; `null` when it can keep them all. */
async function refusalOf(
  store: FollowUpStore,
  entries: readonly FollowUpEntry[],
): Promise<FollowUpRefusal | null> {
  for (const [entry, followUp] of entries.entries()) {
    if (followUp.id !== null) {
      if (!(await store.exists(followUp.id))) return { refused: 'no-follow-up', entry }
    } else if (followUp.item && !(await store.isPublished(followUp.item))) {
      return { refused: 'no-item', entry }
    }
  }
  return null
}

/**
 * Checks every entry before the first write, so one that can't be kept stops them all. A new one
 * already open on the list, or sent twice, is answered with the one there, so a call that failed
 * halfway can be sent again. One handled in the same call, before or after the new one, doesn't
 * stand in its way.
 */
async function saveFollowUps(
  store: FollowUpStore,
  entries: readonly FollowUpEntry[],
  at: string,
): Promise<{ saved: SavedFollowUp[] } | FollowUpRefusal> {
  const refusal = await refusalOf(store, entries)
  if (refusal) return refusal
  const handled = new Set(
    entries.flatMap((entry) => (entry.id !== null && entry.status === 'handled' ? entry.id : [])),
  )
  const staysOpen = (await store.open()).filter(({ id }) => !handled.has(id))
  const listed = new Map(staysOpen.map((open) => [sameFollowUpKey(open), open.id]))
  const saved: SavedFollowUp[] = []
  for (const entry of entries) {
    if (entry.id !== null) {
      const { id, ...changes } = entry
      await store.look(id, changes, at)
      saved.push({ status: 'updated', id })
      continue
    }
    const key = sameFollowUpKey(entry)
    const there = listed.get(key)
    if (there !== undefined) {
      saved.push({ status: 'already-listed', id: there })
      continue
    }
    const { id: _new, ...followUp } = entry
    const id = await store.add(followUp)
    listed.set(key, id)
    saved.push({ status: 'added', id })
  }
  return { saved }
}

export const followUpFlows = (store: FollowUpStore, clock: FollowUpClock): FollowUpFlows => ({
  async findFollowUps(caller) {
    if (!maySave(caller)) return null
    const { today } = clock()
    return { today, items: listFollowUps(await store.open(), today) }
  },
  async saveFollowUps(caller, entries) {
    if (!maySave(caller)) return { refused: 'not-allowed', entry: 0 }
    return saveFollowUps(store, entries, clock().now.toISOString())
  },
})

/** Does every write in turn, the rest too when one fails, then fails with every reason. */
async function allOrFail(writes: readonly (() => Promise<unknown>)[]): Promise<void> {
  const reasons: unknown[] = []
  for (const write of writes) await write().catch((reason: unknown) => reasons.push(reason))
  if (reasons.length > 0) {
    throw new AggregateError(reasons, `${reasons.length} of ${writes.length} writes failed`)
  }
}

/**
 * The list's upkeep. Every timeline is read before anything is written, and a read that fails
 * throws, so a list half read never lets a follow-up go. One the store refuses holds back no other.
 */
export const followUpUpkeep = (
  store: FollowUpStore,
  timelines: readonly (() => Promise<PublishedTimeline[]>)[],
  siteUrl: string,
  clock: FollowUpClock,
): FollowUpUpkeep => ({
  async syncTimelines() {
    const published: PublishedTimeline[] = []
    for (const read of timelines) published.push(...(await read()))
    const wanted = followUpsOfTimelines(published, { today: clock().today, siteUrl })
    const { add, correct, remove } = planTimelineSync(wanted, await store.ofTimelines(), siteUrl)
    await allOrFail([
      () => store.remove(remove),
      ...correct.map(
        ({ id, facts }) =>
          () =>
            store.correct(id, facts),
      ),
      ...add.map((followUp) => () => store.add(followUp)),
    ])
    return { added: add.length, corrected: correct.length, removed: remove.length }
  },
  followUpsOf: (item) => store.ofItem(item),
  forget: (ids) => store.remove(ids),
})
