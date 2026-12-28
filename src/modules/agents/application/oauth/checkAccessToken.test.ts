import { describe, expect, it } from 'vitest'

import type { NewCredential, OAuthClient } from '../../domain/oauth/types'
import type { AuthorizationStores } from '../../domain/ports'
import { fakeClient, inMemoryOAuthStores } from '../../testing/inMemoryOAuthStores'
import { checkAccessToken } from './checkAccessToken'

/**
 * The check on every MCP call with an access token (#1936), on the in-memory stores the contract
 * holds to the Payload ones: each thing that ends a token gives the same answer, with no reason.
 * The same through the real address, where it is a 401: `cms/oauth/mcpRefusals.payload.test.ts`.
 */

const RESOURCE = 'https://sprechereast.com/api/mcp'
const NOW = new Date('2026-12-27T12:00:00.000Z')
const PAST = new Date('2026-12-27T11:59:59.000Z')
const LATER = new Date('2026-12-27T13:00:00.000Z')
const TOKEN = 'sea_the-token'
const REFUSED = { ok: false }

type World = {
  token?: Partial<NewCredential>
  client?: Partial<OAuthClient>
  agentIds?: string[]
  /** What happens after the token was saved */
  then?: (stores: AuthorizationStores) => Promise<unknown>
}

async function stored({ token, client, agentIds = ['1'], then }: World = {}) {
  const stores = inMemoryOAuthStores({
    clients: [fakeClient({ id: '3', agentId: '1', ...client })],
    agentIds,
  })
  await stores.credentials.save({
    kind: 'access',
    secret: TOKEN,
    family: 'family-1',
    clientId: '3',
    agentId: '1',
    consentedBy: '2',
    resource: RESOURCE,
    scope: ['read', 'suggest'],
    expiresAt: LATER,
    ...token,
  })
  await then?.(stores)
  return stores
}
const check = async (world?: World, token = TOKEN) =>
  checkAccessToken(await stored(world), token, RESOURCE, NOW)

describe('a token that may be used', () => {
  it('names its client’s record, the account it acts as and what it may do', async () => {
    expect(await check()).toEqual({
      ok: true,
      clientRecord: '3',
      agentId: '1',
      scopes: ['read', 'suggest'],
    })
  })

  it('may do no more than its client’s record allows now, nor than it was given', async () => {
    expect(await check({ client: { scopes: ['read'] } })).toMatchObject({ scopes: ['read'] })
    expect(await check({ token: { scope: ['read'] } })).toMatchObject({ scopes: ['read'] })
    expect(
      await check({ client: { scopes: ['suggest'] }, token: { scope: ['read'] } }),
    ).toMatchObject({ ok: true, scopes: [] })
  })
})

describe('a token that may not', () => {
  it.each<[string, World]>([
    ['is a refresh token', { token: { kind: 'refresh' } }],
    ['is a code', { token: { kind: 'code' } }],
    ['is for another address', { token: { resource: 'https://sprechereast.com/api/graphql' } }],
    ['expired', { token: { expiresAt: PAST } }],
    ['expires at this moment', { token: { expiresAt: NOW } }],
    ['has a client that was switched off', { client: { enabled: false } }],
    ['has a client that expired', { client: { expiresAt: PAST } }],
    [
      'was given as another agent account than its client has now',
      { client: { agentId: '5' }, agentIds: ['1', '5'] },
    ],
    ['has an account that is gone or no longer an agent’s', { agentIds: [] }],
    [
      'was revoked',
      { then: ({ credentials }) => credentials.revokeUnrevoked({ clientRecord: '3' }, PAST) },
    ],
    [
      'was saved while its family was ending, and carries no mark itself',
      {
        token: { secret: 'sea_earlier' },
        then: async ({ credentials }) => {
          const first = await credentials.findBySecret('sea_earlier')
          if (!first) throw new Error('The first token was not stored')
          await credentials.endFamily('family-1', PAST)
          await credentials.save({
            ...first,
            kind: 'access',
            secret: TOKEN,
            clientId: '3',
            redirectUri: undefined,
            codeChallenge: undefined,
          })
          const saved = await credentials.findBySecret(TOKEN)
          expect(saved?.revokedAt).toBeNull()
        },
      },
    ],
  ])('%s: refused, with nothing said of why', async (_what, world) => {
    expect(await check(world)).toEqual(REFUSED)
  })

  it('was never issued', async () => {
    expect(await check({}, `${TOKEN}x`)).toEqual(REFUSED)
    expect(await check({}, '')).toEqual(REFUSED)
  })
})

describe('a read that fails', () => {
  const down = () => Promise.reject(new Error('database down'))

  it('throws, whichever it is, so nobody is let in', async () => {
    const stores = await stored()
    const { credentials, accounts } = stores
    for (const broken of [
      { credentials: { ...credentials, findBySecret: down }, accounts },
      { credentials: { ...credentials, isFamilyEnded: down }, accounts },
      { credentials, accounts: { isAgent: down } },
    ]) {
      await expect(checkAccessToken(broken, TOKEN, RESOURCE, NOW)).rejects.toThrow('database down')
    }
  })
})
