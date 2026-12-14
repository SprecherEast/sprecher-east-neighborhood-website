import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionConfig,
  PayloadRequest,
} from 'payload'

import { relationId } from '@/platform/lib'
import { toItemId } from '@/platform/payload/storedId'

import type { RunLinks } from '../domain/ports'
import type { UpkeepReach } from './flows'

/*
 * The run log's keeper hooks (#1698): after a save or delete of an event or post, and after a
 * report, the runs behind it may gain their keeper mark. The marks are worked out by the use cases
 * in `application/runs/keepers.ts` (#1931), reached through the upkeep flows `cms.ts` binds; these
 * hooks read their input, call the flow, and log a failure and leave it for the hourly pass, never
 * throwing, so a refresh can't undo or block the save that caused it.
 */

/** An event or post as its hooks get it: only what the keeper refresh reads. */
type ItemDoc = RunLinks & { id: number; title?: string | null; _status?: string | null }

/** The run links of an earlier version, when there was one. */
const linksOf = (doc: RunLinks | null | undefined): RunLinks | null =>
  doc ? { agentRunId: doc.agentRunId, sourceRunId: doc.sourceRunId } : null

/** Refreshes the marks of the runs behind an item; a failure is logged, never thrown. */
async function afterItem(
  reach: UpkeepReach<'refreshAfterItem'>,
  req: PayloadRequest,
  kind: string,
  doc: ItemDoc,
  how: { previous?: RunLinks | null; deleted?: boolean },
) {
  try {
    const item = {
      kind,
      id: toItemId(doc.id),
      title: doc.title ?? '',
      published: doc._status === 'published',
      ...linksOf(doc),
    }
    await reach(req).refreshAfterItem(item, how)
  } catch (error) {
    req.payload.logger.warn({ err: error }, `Keeper marks not refreshed after ${kind} ${doc.id}`)
  }
}

/**
 * For `payload.config.ts` (decision 0008), through `cms.ts`: adds the keeper refresh to events and
 * posts, which the agents module doesn't own, after their own hooks.
 */
export const withRunKeepers =
  (reach: UpkeepReach<'refreshAfterItem'>) =>
  (collection: CollectionConfig): CollectionConfig => {
    const refreshAfterChange: CollectionAfterChangeHook = async ({
      collection: { slug },
      doc,
      previousDoc,
      req,
    }) => {
      await afterItem(reach, req, slug, doc, { previous: linksOf(previousDoc) })
      return doc
    }
    const refreshAfterDelete: CollectionAfterDeleteHook = async ({
      collection: { slug },
      doc,
      req,
    }) => {
      await afterItem(reach, req, slug, doc, { deleted: true })
      return doc
    }
    return {
      ...collection,
      hooks: {
        ...collection.hooks,
        afterChange: [...(collection.hooks?.afterChange ?? []), refreshAfterChange],
        afterDelete: [...(collection.hooks?.afterDelete ?? []), refreshAfterDelete],
      },
    }
  }

/** After a report is added or changed: its run may gain its mark. */
export const refreshAfterReport =
  (reach: UpkeepReach<'refreshKeepers'>): CollectionAfterChangeHook =>
  async ({ doc, req }) => {
    const run = relationId(doc.run)
    try {
      if (typeof run === 'number') await reach(req).refreshKeepers({ ids: [toItemId(run)] })
    } catch (error) {
      req.payload.logger.warn({ err: error }, `Keeper mark not refreshed after report ${doc.id}`)
    }
    return doc
  }
