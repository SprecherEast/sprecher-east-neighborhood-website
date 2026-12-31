import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20261215_055932_live_check'
import {
  createMigratedDatabase,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The `live_check` migration (#1977), run the way production runs it: every migration before it,
 * then this one. It adds the live check's three columns to the review log, the outcome indexed and
 * empty, the tries starting at 0; rolling back takes them and the index away again.
 */

const MIGRATION = '20261215_055932_live_check'
const ADDED = ['live_check', 'live_check_tries', 'live_checked_at']
let database: TestDatabase

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

const columns = async () =>
  database.query<{ name: string; dflt_value: string | null }>('PRAGMA table_info(agent_reviews)')
const indexes = async () =>
  (await database.query<{ name: string }>('PRAGMA index_list(agent_reviews)')).map((i) => i.name)

describe('the live_check migration', () => {
  it('ships', () => {
    expect(migrations.map((migration) => migration.name)).toContain(MIGRATION)
  })

  it('adds the three columns, the outcome indexed and the tries starting at 0, then takes them away', async () => {
    const before = (await columns()).map(({ name }) => name)
    expect(before.filter((name) => ADDED.includes(name))).toEqual([])

    await database.run(up)
    const added = (await columns()).filter(({ name }) => ADDED.includes(name))
    expect(added.map(({ name }) => name).sort()).toEqual(ADDED)
    expect(added.find(({ name }) => name === 'live_check_tries')?.dflt_value).toBe('0')
    expect(await indexes()).toContain('agent_reviews_live_check_idx')

    await database.run(down)
    expect((await columns()).map(({ name }) => name)).toEqual(before)
    expect(await indexes()).not.toContain('agent_reviews_live_check_idx')
  })
})
