import type { Client } from '@libsql/client'
import type { Payload, SanitizedConfig } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { SlidingWindowCounter } from '@/platform/lib'
import {
  type Account,
  bootPayload,
  createAccount,
} from '@/platform/payload/testing/inMemoryPayload'
import { createMcpKey, mcpClient } from '@/platform/payload/testing/mcpRequest'

import { bearerChallenge } from '../../domain/oauth/metadata'
import { onlyDoc, registerClient, RESOURCE, signIn } from '../../testing/oauthFlow'

/**
 * The lock on every MCP call (#1501, #1936), through the real config and the real address: whatever
 * ends an access token stops the very next call, and every refusal is one answer, the same 401 with
 * the same challenge and the same words, so nothing says which check failed. What a token may do
 * once let in is `mcpOAuth.payload.test.ts` and `cms/scopes.payload.test.ts`; each check in its
 * order, on the fakes, is `application/oauth/checkAccessToken.test.ts`.
 */

vi.mock('server-only', () => ({}))

let config: SanitizedConfig
let payload: Payload
let admin: Account
let mcp: ReturnType<typeof mcpClient>

beforeAll(async () => {
  ;({ payload, config } = await bootPayload())
  mcp = mcpClient(config)
  admin = await createAccount(payload, 'admin', 'ana')
}, 60_000)

const list = (token: string | null) => mcp.call('tools/list', {}, token)

/** A tool signed in as an agent account of its own, whose token is let in */
async function connected(name: string) {
  const agent = await createAccount(payload, 'agent', name)
  const clientId = await registerClient(payload, admin, agent, { name })
  const { body } = await signIn(payload, admin, clientId)
  const client = onlyDoc(
    await payload.find({
      collection: 'oauth-clients',
      where: { clientId: { equals: clientId } },
      depth: 0,
      overrideAccess: true,
    }),
  )
  expect((await list(body.access_token)).status).toBe(200)
  return { agent, client, clientId, token: body.access_token }
}
type Connected = Awaited<ReturnType<typeof connected>>

/** The tool's rows of one kind, as stored */
const rowOf = async ({ client }: Connected, kind: 'code' | 'access' | 'refresh') =>
  onlyDoc(
    await payload.find({
      collection: 'oauth-tokens',
      where: { client: { equals: client.id }, kind: { equals: kind } },
      depth: 0,
      overrideAccess: true,
    }),
  )

/** Changes the tool's client in Admin */
const saveClient = ({ client }: Connected, data: Record<string, unknown>) =>
  payload.update({
    collection: 'oauth-clients',
    id: client.id,
    data,
    user: admin,
    overrideAccess: false,
  })

/** Changes a stored row past every hook, as nothing but the database would */
const store = (
  collection: 'users' | 'oauth-clients' | 'oauth-tokens',
  id: number,
  data: Record<string, unknown>,
) => payload.db.updateOne({ collection, id, data })

/** Takes an account's row away, which the database refuses while a token names it */
async function removeAccount(id: number) {
  const { client } = payload.db as unknown as { client: Client }
  await client.execute('PRAGMA foreign_keys = OFF')
  try {
    await client.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [id] })
  } finally {
    await client.execute('PRAGMA foreign_keys = ON')
  }
}

/** The one answer to a call that is not let in, which a token nobody issued gets */
async function expectRefused(answer: Awaited<ReturnType<typeof list>>) {
  const unknown = await list('sea_nobody-was-given-this')
  expect(unknown.status).toBe(401)
  expect(unknown.headers.get('WWW-Authenticate')).toBe(bearerChallenge(new URL(RESOURCE).origin))
  expect(answer.status).toBe(401)
  expect([...answer.headers]).toEqual([...unknown.headers])
  expect(answer.body).toEqual(unknown.body)
}

describe('what stops the very next call of a token that worked', () => {
  it.each<[string, (tool: Connected) => Promise<unknown>]>([
    [
      'its own row was revoked',
      async (tool) =>
        store('oauth-tokens', (await rowOf(tool, 'access')).id, {
          revokedAt: new Date().toISOString(),
        }),
    ],
    [
      // As a token saved while its family was ending: its own row says nothing
      'another credential of its family was revoked, and not its own row',
      async (tool) =>
        store('oauth-tokens', (await rowOf(tool, 'refresh')).id, {
          revokedAt: new Date().toISOString(),
        }),
    ],
    [
      'it expired',
      async (tool) =>
        store('oauth-tokens', (await rowOf(tool, 'access')).id, {
          expiresAt: new Date(Date.now() - 1000).toISOString(),
        }),
    ],
    [
      'it is for another address',
      async (tool) =>
        store('oauth-tokens', (await rowOf(tool, 'access')).id, {
          resource: 'https://sprechereast.com/api/graphql',
        }),
    ],
    ['its client was switched off', (tool) => saveClient(tool, { enabled: false })],
    [
      'its client expired',
      (tool) => saveClient(tool, { expiresAt: new Date(Date.now() - 1000).toISOString() }),
    ],
    [
      'its client acts as another agent account, whatever became of its row',
      async (tool) =>
        store('oauth-clients', tool.client.id, {
          agent: (await createAccount(payload, 'agent', `${tool.agent.name}-next`)).id,
        }),
    ],
    ['its account is an editor now', (tool) => store('users', tool.agent.id, { role: 'editor' })],
    ['its account is an admin now', (tool) => store('users', tool.agent.id, { role: 'admin' })],
    ['its account is gone', (tool) => removeAccount(tool.agent.id)],
  ])('%s', async (what, end) => {
    const tool = await connected(`tool-${what.replace(/[^a-z]+/g, '-')}`)
    await end(tool)
    await expectRefused(await list(tool.token))
  })

  it('its client was moved to another agent account in Admin, and it stays refused once moved back', async () => {
    const tool = await connected('moved')
    const next = await createAccount(payload, 'agent', 'moved-to')
    await saveClient(tool, { agent: next.id })
    await expectRefused(await list(tool.token))
    await saveClient(tool, { agent: tool.agent.id })
    await expectRefused(await list(tool.token))
    expect((await rowOf(tool, 'access')).revokedAt).toBeTruthy()
    expect((await rowOf(tool, 'refresh')).revokedAt).toBeTruthy()
  })

  it('an admin revoked another credential of its family in Admin, which marks every one', async () => {
    const tool = await connected('revoked')
    const at = '2026-12-01T10:00:00.000Z'
    await payload.update({
      collection: 'oauth-tokens',
      id: (await rowOf(tool, 'refresh')).id,
      data: { revokedAt: at },
      user: admin,
      overrideAccess: false,
    })
    await expectRefused(await list(tool.token))
    for (const kind of ['code', 'access', 'refresh'] as const) {
      expect((await rowOf(tool, kind)).revokedAt).toBe(at)
    }
  })
})

describe('a read that fails lets nobody in', () => {
  it('the account: the same refusal, and the token works again once it can be read', async () => {
    const tool = await connected('unread')
    const readById = payload.findByID.bind(payload)
    const broken = vi
      .spyOn(payload, 'findByID')
      .mockImplementation(((args: { collection: string }) =>
        args.collection === 'users'
          ? Promise.reject(new Error('database down'))
          : readById(args as never)) as never)
    vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)
    await expectRefused(await list(tool.token))
    broken.mockRestore()
    expect((await list(tool.token)).status).toBe(200)
  })

  it.each([
    ['the token', 0],
    ['its family', 1],
  ])('%s: a server error that says nothing of it', async (what, readsBefore) => {
    const tool = await connected(`broken-${what.replace(' ', '-')}`)
    const find = payload.find.bind(payload)
    let reads = 0
    vi.spyOn(payload, 'find').mockImplementation(((args: { collection: string }) =>
      args.collection === 'oauth-tokens' && reads++ === readsBefore
        ? Promise.reject(new Error('database down'))
        : find(args as never)) as never)
    vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)
    const answer = await list(tool.token)
    expect(reads).toBe(readsBefore + 1)
    expect(answer.status).toBe(500)
    expect(answer.body.result).toBeUndefined()
    expect(JSON.stringify(answer.body)).not.toContain('database down')
  })
})

describe('the rate limit', () => {
  it('counts a token under its client’s record, and a key under its own', async () => {
    const tool = await connected('counted')
    const key = 'refusals-suite-key-0123456789abcdef'
    const stored = await createMcpKey(payload, admin, tool.agent.id, key)
    const counted = vi.spyOn(SlidingWindowCounter.prototype, 'tryTake')
    expect((await list(tool.token)).status).toBe(200)
    expect((await list(key)).status).toBe(200)
    expect(counted.mock.calls.map(([id]) => id)).toEqual([
      `oauth-client-${tool.client.id}`,
      String(stored.id),
    ])
  })
})
