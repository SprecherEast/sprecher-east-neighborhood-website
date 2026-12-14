import { describe, expect, it } from 'vitest'

import type { NewCredential } from '../../domain/oauth/types'
import { fakeClient, inMemoryOAuthStores } from '../../testing/inMemoryOAuthStores'
import { createOAuthModel } from './model'

/**
 * What the model answers to the library when a code or a refresh token is spent (#1501): the
 * library reads the answer as "this request got in first". The end-to-end races
 * (`race.payload.test.ts`) cannot tell a wrong `true` from the refusal that follows it, so the
 * answer itself is pinned here, on the in-memory stores the contract holds to the real ones (#1924).
 */

const RESOURCE = 'https://sprechereast.com/api/mcp'
const NOW = new Date('2026-12-13T12:00:00.000Z')
const client = fakeClient({ id: '3', clientId: 'mcp_x', agentId: '1' })

const setup = () => {
  const stores = inMemoryOAuthStores({ clients: [client], agentIds: ['1'] })
  return { stores, model: createOAuthModel(stores, RESOURCE, () => NOW) }
}

/** A refresh token of family `family-1`, stored, and as the library would hand it back */
async function stored(stores: ReturnType<typeof setup>['stores']) {
  const credential: NewCredential = {
    kind: 'refresh',
    secret: 'ser_a',
    family: 'family-1',
    clientId: '3',
    agentId: '1',
    consentedBy: '2',
    resource: RESOURCE,
    scope: ['read'],
    expiresAt: new Date('2027-01-01T00:00:00.000Z'),
  }
  await stores.credentials.save(credential)
  const found = await stores.credentials.findBySecret(credential.secret)
  if (!found) throw new Error('The credential was not stored')
  return { credentialId: found.id, user: { family: 'family-1' } }
}

describe.each([
  ['revokeAuthorizationCode', (m: ReturnType<typeof setup>['model'], c: object) =>
    m.revokeAuthorizationCode(c as never)],
  ['revokeToken', (m: ReturnType<typeof setup>['model'], c: object) => m.revokeToken(c as never)],
])('%s', (_name, spend) => {
  it('answers true and keeps the family when this request spent it first', async () => {
    const { stores, model } = setup()
    const spent = await stored(stores)
    expect(await spend(model, spent)).toBe(true)
    expect((await stores.credentials.findBySecret('ser_a'))?.usedAt).toEqual(NOW)
    expect(await stores.credentials.isFamilyEnded('family-1')).toBe(false)
  })

  it('answers false and ends the family when it was already spent (a replay)', async () => {
    const { stores, model } = setup()
    const spent = await stored(stores)
    await stores.credentials.spend(spent.credentialId, NOW)
    expect(await spend(model, spent)).toBe(false)
    expect(await stores.credentials.isFamilyEnded('family-1')).toBe(true)
  })
})

describe('what a code and a token save', () => {
  const libraryClient = { id: 'mcp_x', grants: [], credentialClientId: '3' }
  const who = { agentId: '1', consentedBy: '2', resource: RESOURCE }
  // No scope from the library is no scope stored: a credential never gets one it was not granted
  const held = { agentId: '1', consentedBy: '2', resource: RESOURCE, scope: [] }

  it('gives a code the client, the account and the audience, and no scope when none was granted', async () => {
    const { stores, model } = setup()
    const code = { authorizationCode: 'sec_a', expiresAt: NOW, redirectUri: 'https://x/cb' }
    await model.saveAuthorizationCode(code as never, libraryClient as never, who as never)
    expect(await stores.credentials.findBySecret('sec_a')).toMatchObject({
      ...held,
      kind: 'code',
      client: { id: '3' },
      redirectUri: 'https://x/cb',
    })
  })

  it('gives a token the same, and keeps the family it came from', async () => {
    const { stores, model } = setup()
    const token = { accessToken: 'sea_a', accessTokenExpiresAt: NOW }
    await model.saveToken(token as never, libraryClient as never, { ...who, family: 'f1' } as never)
    expect(await stores.credentials.findBySecret('sea_a')).toMatchObject({
      ...held,
      family: 'f1',
      kind: 'access',
      client: { id: '3' },
    })
  })
})
