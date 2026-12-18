import { and, eq, isNull, sql } from '@payloadcms/db-sqlite/drizzle'
import type { PayloadRequest } from 'payload'

import type { AgentReview } from '@/payload-types'
import { sqliteTable } from '@/platform/payload/sqliteTable'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { ReviewDecisions, SettledReview } from '../../domain/publisherPorts'
import { AGENT_REVIEWS as REVIEWS } from '../../domain/review'
import { REVIEWS_TABLE, toPendingReview, writeReasons } from './reviewRows'

/** A review the publisher settled, as the report of the run that filed its item reads it (#1977). */
const toSettledReview = (doc: AgentReview): SettledReview[] =>
  (doc.status === 'published' || doc.status === 'held') && doc.decidedAt
    ? [
        {
          id: toItemId(doc.id),
          collection: doc.itemCollection,
          item: toItemId(doc.itemId),
          title: doc.title,
          status: doc.status,
          reasons: doc.reasons ?? [],
          decidedAt: doc.decidedAt,
          liveCheck: doc.liveCheck ?? null,
          liveCheckedAt: doc.liveCheckedAt ?? null,
        },
      ]
    : []

/** The live check's side of the review log. */
type LiveChecks = Pick<
  ReviewDecisions,
  'dueForLiveCheck' | 'settleLiveCheck' | 'liveCheckRetried' | 'settledOfRun'
>

/**
 * The live check's side of the review log on Payload (#1977), inside the request `req`, as the
 * server: the published reviews due their live check, the fewest tries first, then the oldest; its
 * outcome recorded with one conditional write that lands only on a published review whose check is
 * still to come, its reasons written just before on the same condition, as a settle is; a try
 * counted the same way; and the published and held reviews of the items a run filed, for that
 * run's report.
 */
export const payloadLiveChecks = (req: PayloadRequest): LiveChecks => ({
  async dueForLiveCheck(before, limit) {
    const most = Math.max(0, Math.floor(limit))
    if (most === 0) return []
    const { docs } = await req.payload.find({
      collection: REVIEWS,
      where: {
        and: [
          { status: { equals: 'published' } },
          { liveCheck: { exists: false } },
          { decidedAt: { less_than_equal: before } },
        ],
      },
      sort: ['liveCheckTries', 'decidedAt', 'id'],
      limit: most,
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.map((doc) => ({
      ...toPendingReview(doc),
      publishedAt: doc.decidedAt ?? '',
      liveCheckTries: doc.liveCheckTries ?? 0,
    }))
  },

  // The reasons first, then one conditional write, as a settle: only a published review whose
  // live check is still to come moves
  async settleLiveCheck(id, { outcome, reasons, at }) {
    const stored = toStoredId(id)
    if (stored === null) return false
    if (reasons.length > 0) {
      await writeReasons(req, stored, sql`status = 'published' AND live_check IS NULL`, reasons)
    }
    const { db, table } = sqliteTable(req.payload, REVIEWS_TABLE)
    const moved = await db
      .update(table)
      .set({ liveCheck: outcome, liveCheckedAt: at, updatedAt: new Date().toISOString() })
      .where(and(eq(table.id, stored), eq(table.status, 'published'), isNull(table.liveCheck)))
      .returning({ id: table.id })
    return moved.length === 1
  },

  async liveCheckRetried(id) {
    const stored = toStoredId(id)
    if (stored === null) return
    const { db, table } = sqliteTable(req.payload, REVIEWS_TABLE)
    await db
      .update(table)
      .set({
        liveCheckTries: sql`coalesce(${table.liveCheckTries}, 0) + 1`,
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(table.id, stored), eq(table.status, 'published'), isNull(table.liveCheck)))
  },

  async settledOfRun(filingRun) {
    const run = toStoredId(filingRun)
    if (run === null) return []
    const { docs } = await req.payload.find({
      collection: REVIEWS,
      where: {
        and: [{ filingRun: { equals: run } }, { status: { in: ['published', 'held'] } }],
      },
      sort: ['decidedAt', 'id'],
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.flatMap(toSettledReview)
  },
})
