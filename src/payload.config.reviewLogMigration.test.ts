import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20261214_213810_review_log'
import {
  createMigratedDatabase,
  insertRawRow,
  listForeignKeys,
  lockDocument,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The `review_log` migration (#2043), run the way production runs it: every migration before it,
 * then this one. It adds the review log's tables, each review pointing at the account that reviewed
 * it and the run that filed the item, and the edit-lock column; rolling back takes them away again,
 * with the edit locks on reviews and only those.
 */

const MIGRATION = '20261214_213810_review_log'
let database: TestDatabase

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
  await database.run(up)
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

const tables = async () =>
  (
    await database.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'agent_reviews%'",
    )
  ).map(({ name }) => name)

const lockColumns = async () =>
  (await database.query<{ name: string }>('PRAGMA table_info(payload_locked_documents_rels)')).map(
    (column) => column.name,
  )

describe('the review_log migration', () => {
  it('ships', () => {
    expect(migrations.map((migration) => migration.name)).toContain(MIGRATION)
  })

  it('adds the reviews, whose reviewer and filing run are let go when either is deleted', async () => {
    expect((await tables()).sort()).toEqual(['agent_reviews', 'agent_reviews_texts'])
    const keys = (await listForeignKeys(database)).filter(({ table }) => table === 'agent_reviews')
    expect(keys.map(({ column, references, onDelete }) => [column, references, onDelete])).toEqual(
      expect.arrayContaining([
        ['reviewer_id', 'users', 'SET NULL'],
        ['filing_run_id', 'agent_runs', 'SET NULL'],
      ]),
    )
  })

  it('takes the tables and the lock column away on rollback, with the locks on reviews only', async () => {
    const run = await insertRawRow(database, 'agent_runs', { run_id: 'scout-1' })
    const review = await insertRawRow(database, 'agent_reviews', {
      item_collection: 'posts',
      item_id: 7,
      judgment: '{}',
      filing_run_id: run,
      reviewed_at: '2026-12-14T12:00:00.000Z',
    })
    await lockDocument(database, 'agent-reviews', review)
    const runLock = await lockDocument(database, 'agent-runs', run)

    await database.run(down)
    expect(await tables()).toEqual([])
    expect(await lockColumns()).not.toContain('agent_reviews_id')
    const locks = await database.query<{ id: number }>('SELECT id FROM payload_locked_documents')
    expect(locks).toEqual([{ id: runLock }])

    await database.run(up)
    expect((await tables()).sort()).toEqual(['agent_reviews', 'agent_reviews_texts'])
    expect(await lockColumns()).toContain('agent_reviews_id')
  })
})
