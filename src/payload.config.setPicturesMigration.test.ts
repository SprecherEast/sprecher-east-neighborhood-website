import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20261202_234124_set_pictures'
import {
  createMigratedDatabase,
  insertRawRow,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The `setPictures` migration (#1671), run the way production runs it: every migration before it,
 * an API key an earlier release left behind, then this one. It adds only the key box the MCP plugin
 * names for the tool, which keys are never offered; rolling back drops it again.
 */

const MIGRATION = '20261202_234124_set_pictures'
let database: TestDatabase
let keyId: number

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
  const agent = await insertRawRow(database, 'users', { email: 'scout@example.com', role: 'agent' })
  keyId = await insertRawRow(database, 'payload_mcp_api_keys', { user_id: agent, label: 'Scout' })
  await database.run(up)
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

const columns = async () =>
  (await database.query<{ name: string }>('PRAGMA table_info(payload_mcp_api_keys)')).map(
    (column) => column.name,
  )

describe('the setPictures migration', () => {
  it('is the last migration, so this test covers what ships', () => {
    expect(migrations.at(-1)?.name).toBe(MIGRATION)
  })

  it('adds the key box the plugin names, on the key that was already there', async () => {
    const [key] = await database.query(
      `SELECT payload_mcp_tool_set_pictures AS s FROM payload_mcp_api_keys WHERE id = ${keyId}`,
    )
    expect(key).toEqual({ s: 1 })
  })

  it('drops the box on rollback and adds it back once', async () => {
    await database.run(down)
    expect(await columns()).not.toContain('payload_mcp_tool_set_pictures')
    await database.run(up)
    expect(await columns()).toContain('payload_mcp_tool_set_pictures')
  })
})
