import { sql, type SQL } from '@payloadcms/db-sqlite/drizzle'
import type { PayloadRequest } from 'payload'

import { relationId } from '@/platform/lib'
import type { AgentReview } from '@/payload-types'
import { sqliteTable } from '@/platform/payload/sqliteTable'
import { toItemId } from '@/platform/payload/storedId'

import type { PendingReview } from '../../domain/publisherPorts'

/*
 * What the review log's stores on Payload share (#2043, #1976, #1977): its tables, a review as the
 * publisher reads it, and the one way a review's reasons are written.
 */

/** The reviews' table in the database, for the writes that must land on a row in one status. */
export const REVIEWS_TABLE = 'agent_reviews'
/** The table Payload keeps a review's reasons in, a row each (its `hasMany` text field). */
const REASONS_TABLE = 'agent_reviews_texts'

/** A pending review as the publisher reads it: its judgment as kept, read again by the publisher. */
export const toPendingReview = (doc: AgentReview): PendingReview => {
  const reviewer = relationId(doc.reviewer)
  return {
    id: toItemId(doc.id),
    collection: doc.itemCollection,
    item: toItemId(doc.itemId),
    title: doc.title,
    version: doc.version,
    judgment: doc.judgment,
    reviewer: reviewer === null ? null : toItemId(reviewer),
    at: doc.reviewedAt,
  }
}

/**
 * Replaces a review's reasons, only while it is still as `still` says (in a status, its live check
 * to come): each statement lands only on such a review, and none touches the review's own row, so
 * a status another runner just wrote is never written back (Payload's own update writes the whole
 * row it found).
 */
export async function writeReasons(
  req: PayloadRequest,
  stored: number,
  still: SQL,
  reasons: readonly string[],
) {
  const { db } = sqliteTable(req.payload, REASONS_TABLE)
  const stillFrom = sql`EXISTS (SELECT 1 FROM ${sql.identifier(REVIEWS_TABLE)} WHERE id = ${stored} AND ${still})`
  const rows = sql.identifier(REASONS_TABLE)
  await db.run(
    sql`DELETE FROM ${rows} WHERE parent_id = ${stored} AND path = 'reasons' AND ${stillFrom}`,
  )
  for (const [at, reason] of reasons.entries()) {
    await db.run(
      sql`INSERT INTO ${rows} ("order", parent_id, path, text) SELECT ${at + 1}, ${stored}, 'reasons', ${reason} WHERE ${stillFrom}`,
    )
  }
}
