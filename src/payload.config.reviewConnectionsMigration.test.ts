import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import {
  CONNECTIONS,
  down,
  OWNERS_CLAUDE_CLIENTS,
  up,
} from '@/migrations/20261214_223214_review_connections'
import {
  createMigratedDatabase,
  insertRawRow,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'
import { sqlRows } from '@/platform/payload/testing/sqlRows'

/**
 * The reviewer's and the scout's connections (#2044), run the way production runs it: every
 * migration before it on an empty SQLite file, the Claude client an earlier release registered,
 * then this one. Each gets an agent account and a public client of its own, with a generated
 * client ID, its scopes and the Claude client's redirect addresses; the Claude client is left as
 * it was. Rolling back takes both away, and no other client of their accounts, and applying again
 * makes them once more; a database with no Claude client gets none. Every later migration finds
 * the Claude client without these two (`OWNERS_CLAUDE_CLIENTS`,
 * `src/payload.config.ownersClaudeClients.test.ts`).
 */

const MIGRATION = '20261214_223214_review_connections'
const CALLBACKS = [
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
]
let database: TestDatabase
let claude: number
let keyId: number

type Connection = { account: number; client: number; clientId: string; name: string }

async function connections(): Promise<Record<string, Connection>> {
  const rows = await database.query<Connection & { email: string }>(
    `SELECT u.email, u.id AS account, c.id AS client, c.client_id AS clientId, c.name
     FROM users u LEFT JOIN oauth_clients c
       ON c.agent_id = u.id AND c.name IN ('Claude reviewer', 'Claude scout')
     WHERE u.email IN ('reviewer@agents.invalid', 'scout@agents.invalid')`,
  )
  return Object.fromEntries(rows.map(({ email, ...rest }) => [email, rest]))
}

/** The connection made for `email`, which the test needs to be there. */
function connectionOf(made: Record<string, Connection>, email: string): Connection {
  const connection = made[email]
  if (!connection) throw new Error(`No connection for ${email}`)
  return connection
}

const listOf = async (statement: string) =>
  (await database.query<{ v: string }>(statement)).map((row) => row.v)
const scopesOf = (client: number) =>
  listOf(`SELECT value AS v FROM oauth_clients_scopes WHERE parent_id = ${client} ORDER BY "order"`)
const redirectsOf = (client: number) =>
  listOf(
    `SELECT uri AS v FROM oauth_clients_redirect_uris WHERE _parent_id = ${client} ORDER BY _order`,
  )

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
  const agent = await insertRawRow(database, 'users', {
    email: 'claude@example.com',
    role: 'agent',
  })
  claude = await insertRawRow(database, 'oauth_clients', {
    name: 'Claude',
    client_id: 'mcp_claude',
    agent_id: agent,
    enabled: 1,
  })
  await database.query(
    `INSERT INTO oauth_clients_redirect_uris (_order, _parent_id, id, uri) VALUES
     (1, ${claude}, 'r1', '${CALLBACKS[1]}'), (2, ${claude}, 'r2', '${CALLBACKS[0]}'),
     (3, ${claude}, 'r3', 'http://localhost:6274/oauth/callback')`,
  )
  await database.query(
    `INSERT INTO oauth_clients_scopes ("order", parent_id, value) VALUES (1, ${claude}, 'read'), (2, ${claude}, 'suggest'), (3, ${claude}, 'publish')`,
  )
  keyId = await insertRawRow(database, 'payload_mcp_api_keys', { user_id: agent, label: 'Scout' })
  await database.run(up)
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

describe('on a database built by the real migrations', () => {
  it('is a migration that ships', () => {
    expect(migrations.map((migration) => migration.name)).toContain(MIGRATION)
  })

  it('adds an agent account and a public client for the reviewer and for the scout', async () => {
    const made = await connections()
    for (const { email, name, client } of CONNECTIONS) {
      const [account] = await database.query(
        `SELECT name, role, hash, salt FROM users WHERE email = '${email}'`,
      )
      expect(account).toEqual({ name, role: 'agent', hash: null, salt: null })
      expect(made[email]?.name).toBe(client)
      expect(made[email]?.clientId).toMatch(/^mcp_[0-9a-f]{32}$/)
    }
    expect(made['reviewer@agents.invalid']?.clientId).not.toBe(
      made['scout@agents.invalid']?.clientId,
    )
  })

  it('gives the reviewer read and review, and the scout read and suggest, never runs', async () => {
    const made = await connections()
    expect(await scopesOf(connectionOf(made, 'reviewer@agents.invalid').client)).toEqual([
      'read',
      'review',
    ])
    expect(await scopesOf(connectionOf(made, 'scout@agents.invalid').client)).toEqual([
      'read',
      'suggest',
    ])
  })

  it('finds the Claude client for later migrations without the reviewer’s or the scout’s', async () => {
    const found = await sqlRows<{ id: number }>(database.payload, OWNERS_CLAUDE_CLIENTS)
    expect(found.map((row) => row.id)).toEqual([claude])
  })

  it('copies the Claude client’s claude.ai and claude.com redirect addresses, nothing else', async () => {
    const made = await connections()
    for (const { client } of Object.values(made)) {
      expect(await redirectsOf(client)).toEqual(CALLBACKS)
    }
  })

  it('leaves the Claude client as it was, and adds the three key boxes', async () => {
    expect(await scopesOf(claude)).toEqual(['read', 'suggest', 'publish'])
    expect(await redirectsOf(claude)).toHaveLength(3)
    const [key] = await database.query(
      `SELECT payload_mcp_tool_set_draft_pictures AS s, payload_mcp_tool_find_review_queue AS f,
       payload_mcp_tool_record_review AS r FROM payload_mcp_api_keys WHERE id = ${keyId}`,
    )
    expect(key).toEqual({ s: 1, f: 1, r: 1 })
  })
})

describe('rolling the migration back and applying it again', () => {
  it('takes both connections, their tokens and the boxes away, then makes them once more', async () => {
    const before = await connections()
    const reviewer = connectionOf(before, 'reviewer@agents.invalid')
    await insertRawRow(database, 'oauth_tokens', {
      kind: 'access',
      token_hash: 'hash-reviewer',
      family: 'family-reviewer',
      client_id: reviewer.client,
      agent_id: reviewer.account,
      resource: 'https://example.com/api/mcp',
      scope: 'read review',
      expires_at: '2027-01-01T00:00:00.000Z',
    })
    await database.run(down)
    expect(await connections()).toEqual({})
    expect(await database.query('SELECT id FROM oauth_tokens')).toEqual([])
    const columns = await database.query<{ name: string }>(
      'PRAGMA table_info(payload_mcp_api_keys)',
    )
    expect(columns.map((c) => c.name)).not.toContain('payload_mcp_tool_record_review')
    expect(await scopesOf(claude)).toEqual(['read', 'suggest', 'publish'])

    await database.run(up)
    const after = await connections()
    expect(Object.keys(after).sort()).toEqual(['reviewer@agents.invalid', 'scout@agents.invalid'])
    expect(await scopesOf(connectionOf(after, 'reviewer@agents.invalid').client)).toEqual([
      'read',
      'review',
    ])
    expect(await redirectsOf(connectionOf(after, 'scout@agents.invalid').client)).toEqual(CALLBACKS)
    // A fresh client ID: a connector set up with the old one signs in again
    expect(after['reviewer@agents.invalid']?.clientId).not.toBe(reviewer.clientId)
  })

  it('keeps an account that answers for a run, and reuses it when applied again', async () => {
    const scout = connectionOf(await connections(), 'scout@agents.invalid')
    await insertRawRow(database, 'agent_runs', {
      agent_id: scout.account,
      agent_name: 'Sprecher East scout',
      run_id: 'scout-run-1',
      pipeline_version: '1',
      repo_commit: 'abc1234',
      started_at: '2026-12-14T08:00:00.000Z',
      status: 'running',
    })
    await database.run(down)
    const kept = await database.query(`SELECT id FROM users WHERE email = 'scout@agents.invalid'`)
    expect(kept).toEqual([{ id: scout.account }])
    expect(
      await database.query(`SELECT id FROM oauth_clients WHERE agent_id = ${scout.account}`),
    ).toEqual([])
    await database.run(up)
    const again = connectionOf(await connections(), 'scout@agents.invalid')
    expect(again.account).toBe(scout.account)
    expect(await scopesOf(again.client)).toEqual(['read', 'suggest'])
  })

  it('leaves another client of the account, and its tokens, as they are', async () => {
    const reviewer = connectionOf(await connections(), 'reviewer@agents.invalid')
    const other = await insertRawRow(database, 'oauth_clients', {
      name: 'Reviewer, by hand',
      client_id: 'mcp_by_hand',
      agent_id: reviewer.account,
      enabled: 1,
    })
    await insertRawRow(database, 'oauth_tokens', {
      kind: 'access',
      token_hash: 'hash-by-hand',
      family: 'family-by-hand',
      client_id: other,
      agent_id: reviewer.account,
      resource: 'https://example.com/api/mcp',
      scope: 'read',
      expires_at: '2027-01-01T00:00:00.000Z',
    })
    await database.run(down)
    expect(
      await database.query(`SELECT id FROM oauth_clients WHERE agent_id = ${reviewer.account}`),
    ).toEqual([{ id: other }])
    expect(await database.query('SELECT client_id FROM oauth_tokens')).toEqual([
      { client_id: other },
    ])
    expect(await connections()).toMatchObject({
      'reviewer@agents.invalid': { account: reviewer.account, client: null },
    })
    // Applied again, the account gets its own client back, and the one by hand gains nothing
    await database.run(up)
    const again = connectionOf(await connections(), 'reviewer@agents.invalid')
    expect(again.client).not.toBe(other)
    expect(await scopesOf(again.client)).toEqual(['read', 'review'])
    expect(await scopesOf(other)).toEqual([])
    expect(await redirectsOf(other)).toEqual([])
    await database.query(`DELETE FROM oauth_tokens WHERE client_id = ${other}`)
    await database.query(`DELETE FROM oauth_clients WHERE id = ${other}`)
  })

  it('takes review away from any client or key that holds it, as the code before it knows no such scope', async () => {
    await database.query(
      `INSERT INTO payload_mcp_api_keys_scopes ("order", parent_id, value) VALUES (1, ${keyId}, 'read'), (2, ${keyId}, 'review')`,
    )
    await database.run(down)
    expect(
      await listOf(`SELECT value AS v FROM payload_mcp_api_keys_scopes WHERE parent_id = ${keyId}`),
    ).toEqual(['read'])
    expect(
      await listOf(`SELECT value AS v FROM oauth_clients_scopes WHERE value = 'review'`),
    ).toEqual([])
    await database.run(up)
  })
})

describe('on a database with no Claude client', () => {
  let empty: TestDatabase

  beforeAll(async () => {
    empty = await createMigratedDatabase({ before: MIGRATION })
    await empty.run(up)
  }, 180_000)

  afterAll(async () => {
    await empty?.cleanup()
  })

  it('creates no account and no client, and still rolls back', async () => {
    expect(await empty.query(`SELECT id FROM users WHERE email LIKE '%@agents.invalid'`)).toEqual(
      [],
    )
    expect(await empty.query('SELECT id FROM oauth_clients')).toEqual([])
    await empty.run(down)
    await empty.run(up)
  })
})
