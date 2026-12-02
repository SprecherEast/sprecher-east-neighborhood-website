import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20261202_012042_publish_rule'
import {
  createMigratedDatabase,
  insertRawRow,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The publish rule migration (#1502), run the way production runs it: every migration before it
 * on an empty SQLite file, a key and a post an earlier release left behind, then this one. It adds
 * the switch (off), its category list and the decision field, and changes nothing that exists:
 * a key keeps its scopes, and no scope or row gains `publish`.
 */

const MIGRATION = '20261202_012042_publish_rule'
let database: TestDatabase
let keyId: number
let postId: number

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
  const agent = await insertRawRow(database, 'users', { email: 'scout@example.com', role: 'agent' })
  keyId = await insertRawRow(database, 'payload_mcp_api_keys', { user_id: agent, label: 'Scout' })
  await database.query(
    `INSERT INTO payload_mcp_api_keys_scopes ("order", parent_id, value) VALUES (1, ${keyId}, 'read'), (2, ${keyId}, 'suggest')`,
  )
  postId = await insertRawRow(database, 'posts', {
    title: 'Old',
    slug: 'old',
    _status: 'published',
  })
  await database.run(up)
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

const columnsOf = async (table: string) =>
  (await database.query<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name)

describe('on a database built by the real migrations', () => {
  it('is the last migration, so this test covers what ships', () => {
    expect(migrations.at(-1)?.name).toBe(MIGRATION)
  })

  it('starts with direct publishing off and no category listed', async () => {
    const settings = await database.payload.findGlobal({
      slug: 'publish-rule-settings',
      depth: 0,
      overrideAccess: true,
    })
    expect(settings.directPublishing).toBeFalsy()
    expect(settings.categories ?? []).toEqual([])
  })

  it('adds the decision field to posts, events and their versions, empty on what exists', async () => {
    for (const table of ['posts', 'events']) {
      expect(await columnsOf(table)).toContain('publish_decision')
      expect(await columnsOf(`_${table}_v`)).toContain('version_publish_decision')
    }
    const [post] = await database.query(`SELECT publish_decision FROM posts WHERE id = ${postId}`)
    expect(post?.publish_decision).toBeNull()
  })

  it('gives no existing key the publish scope', async () => {
    const rows = await database.query(
      `SELECT value FROM payload_mcp_api_keys_scopes WHERE parent_id = ${keyId} ORDER BY "order"`,
    )
    expect(rows.map((row) => row.value)).toEqual(['read', 'suggest'])
  })
})

describe('rolling the migration back and applying it again', () => {
  it('removes the settings and the field, then adds them back', async () => {
    await database.run(down)
    const tables = await database.query(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'publish_rule_settings%'`,
    )
    expect(tables).toEqual([])
    expect(await columnsOf('posts')).not.toContain('publish_decision')
    await database.run(up)
    expect(await columnsOf('events')).toContain('publish_decision')
  })
})
