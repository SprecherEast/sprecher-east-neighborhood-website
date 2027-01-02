import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20270102_030000_follow_ups'
import {
  createMigratedDatabase,
  insertRawRow,
  listForeignKeys,
  lockDocument,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The `follow_ups` migration (#2284), run the way production runs it: every migration before it,
 * then this one. It adds the follow-ups list, each linked to the post, event or page it belongs
 * to, and the edit-lock column; rolling back takes them away again, with the edit locks on
 * follow-ups and only those.
 */

const MIGRATION = '20270102_030000_follow_ups'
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
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'follow_ups%' ORDER BY name",
    )
  ).map(({ name }) => name)

const lockColumns = async () =>
  (await database.query<{ name: string }>('PRAGMA table_info(payload_locked_documents_rels)')).map(
    (column) => column.name,
  )

describe('the follow_ups migration', () => {
  it('ships', () => {
    expect(migrations.map((migration) => migration.name)).toContain(MIGRATION)
  })

  it('adds the list, each follow-up linked to its item', async () => {
    expect(await tables()).toEqual(['follow_ups', 'follow_ups_rels'])
    const keys = (await listForeignKeys(database)).filter(
      ({ table }) => table === 'follow_ups_rels',
    )
    expect(keys.map(({ column, references, onDelete }) => [column, references, onDelete])).toEqual(
      expect.arrayContaining([
        ['parent_id', 'follow_ups', 'CASCADE'],
        ['posts_id', 'posts', 'CASCADE'],
        ['events_id', 'events', 'CASCADE'],
        ['pages_id', 'pages', 'CASCADE'],
      ]),
    )
  })

  it('takes the list and its lock column away on rollback, with the locks on follow-ups only', async () => {
    const followUp = await insertRawRow(database, 'follow_ups', {
      check: 'Are the rates out?',
      look_at: 'https://city.example/rates',
      next_look: '2027-12-01T00:00:00.000Z',
      status: 'open',
    })
    await lockDocument(database, 'follow-ups', followUp)
    const run = await insertRawRow(database, 'agent_runs', { run_id: 'scout-1' })
    const runLock = await lockDocument(database, 'agent-runs', run)

    await database.run(down)
    expect(await tables()).toEqual([])
    expect(await lockColumns()).not.toContain('follow_ups_id')
    const locks = await database.query<{ id: number }>('SELECT id FROM payload_locked_documents')
    expect(locks).toEqual([{ id: runLock }])

    await database.run(up)
    expect(await tables()).toEqual(['follow_ups', 'follow_ups_rels'])
    expect(await lockColumns()).toContain('follow_ups_id')
  })
})
