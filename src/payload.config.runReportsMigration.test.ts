import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20261205_034752_run_reports'
import {
  createMigratedDatabase,
  insertRawRow,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The run reports migration (#1698), run the way production runs it: every migration before it,
 * a run, a post and the clients, tokens and key an earlier release left behind, then this one. It
 * adds the report and the run an item came from, keeps what was stored, and gives the new `runs`
 * scope once to the Claude client and its live tokens; another client, a switched-off Claude
 * client and the API key keep what they had. Rolling back takes it all away again.
 */

const MIGRATION = '20261205_034752_run_reports'
let database: TestDatabase
let claude: number
let other: number
let off: number
let keyId: number
let runId: number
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
    `INSERT INTO oauth_clients_scopes ("order", parent_id, value) VALUES (1, ${id}, 'read'), (2, ${id}, 'suggest'), (3, ${id}, 'publish')`,
  )
  return { id, agent }
}

async function token(name: string, owner: { id: number; agent: number }, scope: string | null) {
  tokens[name] = await insertRawRow(database, 'oauth_tokens', {
    kind: 'access',
    token_hash: `hash-${name}`,
    family: `family-${name}`,
    client_id: owner.id,
    agent_id: owner.agent,
    resource: 'https://example.com/api/mcp',
    expires_at: '2027-01-01T00:00:00.000Z',
    ...(scope === null ? {} : { scope }),
  })
}

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
  const claudeClient = await client('Claude', 'https://claude.ai/api/mcp/auth_callback', 1)
  const otherClient = await client('Other', 'https://tool.example.com/callback', 1)
  const offClient = await client('Old', 'https://claude.com/api/mcp/auth_callback', 0)
  claude = claudeClient.id
  other = otherClient.id
  off = offClient.id
  await token('claude', claudeClient, 'read suggest publish')
  await token('claudeEmpty', claudeClient, null)
  await token('other', otherClient, 'read suggest')
  keyId = await insertRawRow(database, 'payload_mcp_api_keys', {
    user_id: claudeClient.agent,
    label: 'Scout',
  })
  await database.query(
    `INSERT INTO payload_mcp_api_keys_scopes ("order", parent_id, value) VALUES (1, ${keyId}, 'read'), (2, ${keyId}, 'suggest')`,
  )
  runId = await insertRawRow(database, 'agent_runs', {
    agent_id: claudeClient.agent,
    run_id: 'scout-2026-12-01',
    agent_name: 'Local Scout',
    pipeline_version: 1,
    repo_commit: 'a'.repeat(40),
    started_at: '2026-12-01T00:00:00.000Z',
    status: 'succeeded',
  })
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

const columnsOf = async (table: string) =>
  (await database.query<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name)

describe('on a database built by the real migrations', () => {
  it('is the last migration, so this test covers what ships', () => {
    expect(migrations.at(-1)?.name).toBe(MIGRATION)
  })

  it('adds the report and keeper mark to runs and both runs to events, posts and versions', async () => {
    expect(await columnsOf('agent_runs')).toEqual(
      expect.arrayContaining(['report', 'is_keeper', 'kept_for']),
    )
    for (const table of ['events', 'posts']) {
      expect(await columnsOf(table)).toEqual(
        expect.arrayContaining(['agent_run_id', 'source_run_id']),
      )
      expect(await columnsOf(`_${table}_v`)).toEqual(
        expect.arrayContaining(['version_agent_run_id', 'version_source_run_id']),
      )
    }
  })

  it('keeps the run that was already stored, with no report and unmarked', async () => {
    const [run] = await database.query(
      `SELECT run_id, report, is_keeper FROM agent_runs WHERE id = ${runId}`,
    )
    expect(run).toEqual({ run_id: 'scout-2026-12-01', report: null, is_keeper: 0 })
  })

  it('gives the Claude client and its live tokens runs', async () => {
    expect(await scopesOf('oauth_clients_scopes', claude)).toEqual([
      'read',
      'suggest',
      'publish',
      'runs',
    ])
    expect(await tokenScope('claude')).toBe('read suggest publish runs')
    // A token that held no scope never had a power to widen
    expect(await tokenScope('claudeEmpty')).toBeNull()
  })

  it('leaves another client, a switched-off client, their tokens and the key as they were', async () => {
    expect(await scopesOf('oauth_clients_scopes', other)).toEqual(['read', 'suggest', 'publish'])
    expect(await scopesOf('oauth_clients_scopes', off)).toEqual(['read', 'suggest', 'publish'])
    expect(await tokenScope('other')).toBe('read suggest')
    expect(await scopesOf('payload_mcp_api_keys_scopes', keyId)).toEqual(['read', 'suggest'])
  })
})

describe('rolling the migration back and applying it again', () => {
  it('takes it all away, then gives the same back once', async () => {
    await database.run(down)
    expect(await columnsOf('agent_runs')).not.toContain('report')
    expect(await columnsOf('events')).not.toContain('agent_run_id')
    expect(await scopesOf('oauth_clients_scopes', claude)).toEqual(['read', 'suggest', 'publish'])
    expect(await tokenScope('claude')).toBe('read suggest publish')
    await database.run(up)
    await database.run(down)
    await database.run(up)
    expect(await scopesOf('oauth_clients_scopes', claude)).toEqual([
      'read',
      'suggest',
      'publish',
      'runs',
    ])
    expect(await tokenScope('claude')).toBe('read suggest publish runs')
  })
})
