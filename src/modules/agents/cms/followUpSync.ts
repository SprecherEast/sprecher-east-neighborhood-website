import type {
  CollectionAfterDeleteHook,
  CollectionBeforeDeleteHook,
  CollectionConfig,
  PayloadRequest,
  TaskConfig,
} from 'payload'

import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'
import { toItemId } from '@/platform/payload/storedId'

import type { FollowUpUpkeep, SyncedFollowUps } from '../domain/followUpPorts'
import { isFollowUpCollection } from '../domain/followUps'

/*
 * What keeps the follow-ups list true to the site by itself (#2284): an hourly job that matches it
 * to the published timelines, and hooks that let go of a deleted item's follow-ups. They reach the
 * core through the upkeep flows `cms.ts` binds.
 */

/** The upkeep flows named, of a request's: all the job or the hooks may reach. */
type Reach<Name extends keyof FollowUpUpkeep> = (req: PayloadRequest) => Pick<FollowUpUpkeep, Name>

/** The task's slug in Payload's jobs queue. */
export const FOLLOW_UP_SYNC_TASK = 'syncTimelineFollowUps'

/**
 * Every hour, beside the retention tasks: adds the dates of new and edited timelines and lets go
 * of those no longer there. A failure fails the job, which Payload logs;
 * the next hour tries again.
 */
export const createFollowUpSyncTask = (
  reach: Reach<'syncTimelines'>,
): TaskConfig<{ input: object; output: SyncedFollowUps }> => ({
  slug: FOLLOW_UP_SYNC_TASK,
  label: 'Match the follow-ups list to the timelines',
  schedule: RETENTION_SCHEDULE,
  handler: async ({ req }) => {
    const output = await withoutPersonalData(FOLLOW_UP_SYNC_TASK, () => reach(req).syncTimelines())
    const { added, corrected, removed } = output
    req.payload.logger.info(
      `Follow-ups: ${added} added, ${corrected} corrected, ${removed} removed`,
    )
    return { output }
  },
})

/** Where a delete keeps the follow-ups it found, for the same request's hook after it. */
const contextKey = (slug: string, id: number | string) => `followUps:${slug}:${id}`

/**
 * For `payload.config.ts` (decision 0008), through `cms.ts`: adds to posts, events and pages,
 * which this area doesn't own, the removal of a deleted item's follow-ups. They are looked up
 * before the delete, since the database drops their link to the item with it, and removed after,
 * so a delete that fails loses none. The ids are kept on `req.context` as it is after the lookup,
 * because Payload puts a new object there on each of its own reads. A failure here is logged, never
 * thrown, so it can't block the delete.
 */
export const withFollowUps =
  (reach: Reach<'followUpsOf' | 'forget'>) =>
  (collection: CollectionConfig): CollectionConfig => {
    const find: CollectionBeforeDeleteHook = async ({ collection: { slug }, id, req }) => {
      if (!isFollowUpCollection(slug)) return
      try {
        const found = await reach(req).followUpsOf({ collection: slug, id: toItemId(id) })
        req.context[contextKey(slug, id)] = found
      } catch (error) {
        req.payload.logger.warn({ err: error }, `Follow-ups not read before ${slug} ${id}`)
      }
    }
    const forget: CollectionAfterDeleteHook = async ({ collection: { slug }, doc, id, req }) => {
      const found = req.context[contextKey(slug, id)]
      try {
        if (Array.isArray(found)) await reach(req).forget(found)
      } catch (error) {
        req.payload.logger.warn({ err: error }, `Follow-ups not removed after ${slug} ${id}`)
      }
      return doc
    }
    return {
      ...collection,
      hooks: {
        ...collection.hooks,
        beforeDelete: [...(collection.hooks?.beforeDelete ?? []), find],
        afterDelete: [...(collection.hooks?.afterDelete ?? []), forget],
      },
    }
  }
