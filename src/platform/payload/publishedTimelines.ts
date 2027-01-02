import type { PayloadRequest } from 'payload'

import { documentHref } from '@/platform/lib/documentHref'
import {
  type PublishedMilestone,
  type PublishedTimeline,
  type PublishedTimelines,
  type TimelineCollection,
  timelineDatesFrom,
} from '@/platform/lib/publishedTimeline'
import type { TimelineEntry } from '@/platform/richtext/editorial/timeline'
import { isSettled } from '@/platform/richtext/editorial/timelineStatus'
import { timelineEntriesIn } from '@/platform/richtext/editorial/timelinesIn'

import { toRichTextValue } from './richTextValue'
import { toItemId } from './storedId'

/** How many items one query reads, so the whole site's text is never held at once. */
const BATCH = 50

const toMilestone = (entry: TimelineEntry): PublishedMilestone => ({
  label: entry.date,
  title: entry.title,
  settled: isSettled(entry.status),
  link: entry.link?.href ?? null,
  days: entry.days,
})

/** The published items stored after `after`, oldest first. */
const nextBatch = (req: PayloadRequest, collection: TimelineCollection, after: number) =>
  req.payload.find({
    collection,
    where: { and: [{ id: { greater_than: after } }, { _status: { equals: 'published' } }] },
    select: { slug: true, content: true, publishedAt: true, createdAt: true },
    sort: 'id',
    limit: BATCH,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })

/**
 * The timelines of every published item of `collection` (#2284), past news included, since it keeps
 * its page. Its owner binds its own collection to this and hands it on. It reads by id, so an item
 * published or taken down meanwhile never makes it skip another.
 */
export const publishedTimelinesOf =
  (collection: TimelineCollection): PublishedTimelines<PayloadRequest> =>
  async (req) => {
    const timelines: PublishedTimeline[] = []
    let after = 0
    for (;;) {
      const { docs } = await nextBatch(req, collection, after)
      for (const doc of docs) {
        const published = timelineDatesFrom(doc).slice(0, 10)
        const entries = timelineEntriesIn(toRichTextValue(doc.content), published)
        if (entries.length > 0) {
          timelines.push({
            collection,
            id: toItemId(doc.id),
            path: documentHref(collection, doc.slug),
            milestones: entries.map(toMilestone),
          })
        }
        after = doc.id
      }
      if (docs.length < BATCH) return timelines
    }
  }
