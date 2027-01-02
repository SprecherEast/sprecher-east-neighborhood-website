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
 * Keeps every entry, or none when one can't be kept: each is checked before the first write. A new
 * one already open on the list, or sent twice, is answered with the one there, so a call that
 * failed halfway can be sent again.
 */
async function saveFollowUps(
  store: FollowUpStore,
  entries: readonly FollowUpEntry[],
  at: string,
): Promise<{ saved: SavedFollowUp[] } | FollowUpRefusal> {
  const refusal = await refusalOf(store, entries)
  if (refusal) return refusal
  const listed = new Map((await store.open()).map((open) => [sameFollowUpKey(open), open.id]))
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

/**
 * The list's upkeep. Every timeline is read before anything is written, and a read that fails
 * throws, so a list half read never lets a follow-up go.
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
    const { add, remove } = planTimelineSync(wanted, await store.ofTimelines())
    await store.remove(remove)
    for (const followUp of add) await store.add(followUp)
    return { added: add.length, removed: remove.length }
  },
  followUpsOf: (item) => store.ofItem(item),
  forget: (ids) => store.remove(ids),
})
