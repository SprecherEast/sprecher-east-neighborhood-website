import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20261202_075615_publish_on_request'
import {
  createMigratedDatabase,
  insertRawRow,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The publish-on-request migration (#1659), run the way production runs it: every migration before
 * it on an empty SQLite file, the clients, tokens and key an earlier release left behind, then this
 * one. The Claude client and its tokens gain `publish` once; another client, a switched-off Claude
 * client, their tokens and the API key keep what they had. Rolling back takes it away again.
 */

const MIGRATION = '20261202_075615_publish_on_request'
let database: TestDatabase
let claude: number
let other: number
let off: number
let keyId: number
const tokens: Record<string, number> = {}

async function client(name: string, uri: string, enabled: number) {
  const agent = await insertRawRow(database, 'users', {
    email: `${name.toLowerCase()}@example.com`,
    role: 'agent',
  })
  const id = await insertRawRow(database, 'oauth_clients', {
    name,
    client_id: `mcp_${name.toLowerCase()}`,
    agent_id: agent,
    enabled,
  })
  await database.query(
    `INSERT INTO oauth_clients_redirect_uris (_order, _parent_id, id, uri) VALUES (1, ${id}, 'r${id}', '${uri}')`,
  )
  await database.query(
    `INSERT INTO oauth_clients_scopes ("order", parent_id, value) VALUES (1, ${id}, 'read'), (2, ${id}, 'suggest')`,
  )
  return { id, agent }
}

async function token(
  name: string,
  owner: { id: number; agent: number },
  scope: string | null,
  extra: Record<string, string> = {},
) {
  tokens[name] = await insertRawRow(database, 'oauth_tokens', {
    kind: 'access',
    token_hash: `hash-${name}`,
    family: `family-${name}`,
    client_id: owner.id,
    agent_id: owner.agent,
    resource: 'https://example.com/api/mcp',
    expires_at: '2027-01-01T00:00:00.000Z',
    ...(scope === null ? {} : { scope }),
    ...extra,
  })
}

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
  const claudeClient = await client('Claude', 'https://claude.ai/api/mcp/auth_callback', 1)
  const otherClient = await client('Other', 'https://tool.example.com/callback', 1)
  const offClient = await client('Old', 'https://claude.ai/api/mcp/auth_callback', 0)
  claude = claudeClient.id
  other = otherClient.id
  off = offClient.id
  await token('claude', claudeClient, 'read suggest')
  await token('claudeEmpty', claudeClient, null)
  await token('claudeRevoked', claudeClient, 'read suggest', {
    revoked_at: '2026-12-01T00:00:00.000Z',
  })
  await token('other', otherClient, 'read suggest')
  await token('off', offClient, 'read suggest')
  keyId = await insertRawRow(database, 'payload_mcp_api_keys', {
    user_id: claudeClient.agent,
    label: 'Scout',
  })
  await database.query(
    `INSERT INTO payload_mcp_api_keys_scopes ("order", parent_id, value) VALUES (1, ${keyId}, 'read'), (2, ${keyId}, 'suggest')`,
  )
  await database.run(up)
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

const scopesOf = async (table: string, parent: number) =>
  (
    await database.query(`SELECT value FROM ${table} WHERE parent_id = ${parent} ORDER BY "order"`)
  ).map((row) => row.value)

const tokenScope = async (name: string) =>
  (await database.query(`SELECT scope FROM oauth_tokens WHERE id = ${tokens[name]}`))[0]?.scope

describe('on a database built by the real migrations', () => {
  it('is the last migration, so this test covers what ships', () => {
    expect(migrations.at(-1)?.name).toBe(MIGRATION)
  })

  it('gives the Claude client and the live tokens it holds publish', async () => {
    expect(await scopesOf('oauth_clients_scopes', claude)).toEqual(['read', 'suggest', 'publish'])
    expect(await tokenScope('claude')).toBe('read suggest publish')
    // A token that held no scope never had a power to widen
    expect(await tokenScope('claudeEmpty')).toBeNull()
    expect(await tokenScope('claudeRevoked')).toBe('read suggest')
  })

  it('leaves another client, a switched-off client, their tokens and the key as they were', async () => {
    expect(await scopesOf('oauth_clients_scopes', other)).toEqual(['read', 'suggest'])
    expect(await scopesOf('oauth_clients_scopes', off)).toEqual(['read', 'suggest'])
    expect(await tokenScope('other')).toBe('read suggest')
    expect(await tokenScope('off')).toBe('read suggest')
    expect(await scopesOf('payload_mcp_api_keys_scopes', keyId)).toEqual(['read', 'suggest'])
  })

  it('adds the key tool boxes the plugin names, which keys are never offered', async () => {
    const [key] = await database.query(
      `SELECT payload_mcp_tool_publish_item AS p, payload_mcp_tool_unpublish_item AS u FROM payload_mcp_api_keys WHERE id = ${keyId}`,
    )
    expect(key).toEqual({ p: 1, u: 1 })
  })
})

describe('rolling the migration back and applying it again', () => {
  it('takes publish away and drops the boxes, then gives the same back once', async () => {
    await database.run(down)
    expect(await scopesOf('oauth_clients_scopes', claude)).toEqual(['read', 'suggest'])
    expect(await tokenScope('claude')).toBe('read suggest')
    const columns = await database.query<{ name: string }>(
      'PRAGMA table_info(payload_mcp_api_keys)',
    )
    expect(columns.map((c) => c.name)).not.toContain('payload_mcp_tool_publish_item')
    await database.run(up)
    expect(await scopesOf('oauth_clients_scopes', claude)).toEqual(['read', 'suggest', 'publish'])
    expect(await tokenScope('claude')).toBe('read suggest publish')
  })

  it('takes publish back from a Claude client switched off since the grant', async () => {
    await database.query(`UPDATE oauth_clients SET enabled = 0 WHERE id = ${claude}`)
    await database.run(down)
    expect(await scopesOf('oauth_clients_scopes', claude)).toEqual(['read', 'suggest'])
    expect(await tokenScope('claude')).toBe('read suggest')
  })
})
