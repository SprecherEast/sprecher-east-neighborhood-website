import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import type { ConsentRequest } from '../../domain/oauth/consent'
import type { Grantee } from '../../domain/oauth/types'
import type { AuthorizationStores } from '../../domain/ports'
import { fakeClient, inMemoryOAuthStores } from '../../testing/inMemoryOAuthStores'
import { createAuthorizationServer } from './authorizationServer'

/**
 * The OAuth library behind the authorization-server port (#1926), on the in-memory stores the
 * contract holds to the Payload ones: it issues a code and trades it, and what it answers the core
 * is a standard OAuth name or a class name, never the library's or a store's own message. The
 * whole protocol, races and replays included, is proven on Payload (`*.payload.test.ts`).
 */

const RESOURCE = 'https://sprechereast.test/api/mcp'
const VERIFIER = 'v'.repeat(43)
const CLIENT = fakeClient({ id: '3', clientId: 'mcp_x', agentId: '1' })
const GRANTEE: Grantee = { agentId: '1', consentedBy: '2', resource: RESOURCE }
const REQUEST: ConsentRequest = {
  clientId: CLIENT.clientId,
  redirectUri: CLIENT.redirectUris[0] ?? '',
  state: 'state-1',
  codeChallenge: createHash('sha256').update(VERIFIER).digest('base64url'),
  resource: RESOURCE,
  scope: 'read',
}
/** A message that must never reach the core: it stands for a query, an address or a token */
const SECRET_MESSAGE = 'select * from oauth_tokens where token_hash = sea_leaked'

const stores = (over: Partial<AuthorizationStores['credentials']> = {}): AuthorizationStores => {
  const real = inMemoryOAuthStores({ clients: [CLIENT], agentIds: ['1'] })
  return { ...real, credentials: { ...real.credentials, ...over } }
}
const serverOn = (on = stores()) => createAuthorizationServer(on, RESOURCE, () => new Date())
const failing = (kind: ErrorConstructor) => async () => {
  throw new kind(SECRET_MESSAGE)
}

const codeForm = (code: string) => ({
  grant_type: 'authorization_code',
  client_id: CLIENT.clientId,
  code,
  code_verifier: VERIFIER,
  redirect_uri: REQUEST.redirectUri,
})

describe('createAuthorizationServer', () => {
  it('issues a code for an approved request, and trades it once for tokens', async () => {
    const server = serverOn()
    const issued = await server.issueCode(REQUEST, GRANTEE)
    if (!issued.ok) throw new Error(`Expected a code, got ${issued.error}`)
    const exchanged = await server.exchange(codeForm(issued.code))
    if (!exchanged.ok) throw new Error('Expected tokens')
    const { tokens } = exchanged
    expect(tokens.accessToken).toMatch(/^sea_/)
    expect(tokens.refreshToken).toMatch(/^ser_/)
    expect(tokens.scope).toEqual(['read'])
    const left = (tokens.accessExpiresAt?.getTime() ?? 0) - Date.now()
    expect(left).toBeGreaterThan(3590 * 1000)
    expect(left).toBeLessThanOrEqual(3600 * 1000)
    expect(await server.exchange(codeForm(issued.code))).toEqual({
      ok: false,
      status: 400,
      error: 'invalid_grant',
    })
  })

  it('refuses a request the library refuses by its standard name', async () => {
    const issued = await serverOn().issueCode({ ...REQUEST, clientId: 'mcp_nobody' }, GRANTEE)
    expect(issued).toEqual({ ok: false, error: 'invalid_client' })
  })

  it('answers a store failure while making a code as server_error, with nothing of its message', async () => {
    const issued = await serverOn(stores({ save: failing(Error) })).issueCode(REQUEST, GRANTEE)
    expect(issued).toEqual({ ok: false, error: 'server_error' })
  })

  it('answers a store failure while trading as its class name alone', async () => {
    const issued = await serverOn().issueCode(REQUEST, GRANTEE)
    if (!issued.ok) throw new Error('Expected a code')
    const broken = serverOn(stores({ findBySecret: failing(TypeError) }))
    const exchanged = await broken.exchange(codeForm(issued.code))
    expect(exchanged).toEqual({ ok: false, failure: 'TypeError' })
    expect(JSON.stringify(exchanged)).not.toContain('sea_leaked')
  })

  it('refuses a grant it does not know, by name', async () => {
    expect(await serverOn().exchange({ grant_type: 'refresh_token', client_id: 'mcp_x' })).toEqual({
      ok: false,
      status: 400,
      error: 'invalid_request',
    })
  })
})
