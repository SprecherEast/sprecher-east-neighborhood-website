import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20261212_172552_redirects_events'
import {
  createMigratedDatabase,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The `redirects_events` migration (#838), run the way production runs it: every migration before
 * it, then this one. It gives a redirect somewhere to point at an event, which the redirects plugin
 * now allows; rolling back removes it again.
 */

const MIGRATION = '20261212_172552_redirects_events'
let database: TestDatabase

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
  await database.run(up)
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

const columns = async () =>
  (await database.query<{ name: string }>('PRAGMA table_info(redirects_rels)')).map(
    (column) => column.name,
  )

describe('the redirects_events migration', () => {
  it('ships', () => {
    expect(migrations.map((migration) => migration.name)).toContain(MIGRATION)
  })

  it('lets a redirect point at an event, next to a page and a post', async () => {
    expect(await columns()).toEqual(expect.arrayContaining(['pages_id', 'posts_id', 'events_id']))
  })

  it('takes the event column away on rollback and adds it back once', async () => {
    await database.run(down)
    expect(await columns()).not.toContain('events_id')
    await database.run(up)
    expect(await columns()).toContain('events_id')
  })
})
