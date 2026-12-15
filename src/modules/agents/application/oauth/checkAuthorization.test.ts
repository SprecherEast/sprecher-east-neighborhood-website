import { describe, expect, it } from 'vitest'

import { CONNECTION_REFUSED, OAUTH_REQUEST_LIMIT } from '../../domain/oauth/constants'
import { fakeClient, inMemoryOAuthStores } from '../../testing/inMemoryOAuthStores'
import { CLIENT, NOW, pageStores, requestParams, SITE } from '../../testing/signInPages'
import { checkAuthorization } from './checkAuthorization'

/**
 * What both sign-in pages check first (#1501), on the fakes (#1925): the client, its redirect
 * address and the request, with the time and this site's addresses given, never read.
 */

const check = (params = requestParams(), headers = new Headers(), now = NOW) =>
  checkAuthorization(pageStores().clients, SITE, params, headers, now)

const errorOf = (checked: Awaited<ReturnType<typeof check>>) => {
  if (checked.kind !== 'redirect') throw new Error(`Expected a redirect, got ${checked.kind}`)
  return new URL(checked.url)
}

describe('checkAuthorization', () => {
  it('passes a complete request, with the client and where it returns to', async () => {
    expect(await check()).toEqual({
      kind: 'ok',
      request: {
        clientId: CLIENT.clientId,
        redirectUri: CLIENT.redirectUris[0],
        state: 'state-1',
        codeChallenge: 'c'.repeat(43),
        resource: SITE.resource,
        scope: 'read suggest',
      },
      clientName: 'Claude',
      agentId: CLIENT.agentId,
      redirectHost: 'claude.ai',
    })
  })

  it("narrows the request to the scopes the client's record allows", async () => {
    const checked = await check(requestParams({ scope: 'read suggest publish runs' }))
    expect(checked).toMatchObject({ kind: 'ok', request: { scope: 'read suggest' } })
  })

  it.each([
    ['an unknown client', { client_id: 'mcp_nobody' }],
    ['an address the client did not register', { redirect_uri: 'https://evil.test/cb' }],
  ])('refuses %s on the site, sending nothing back', async (_name, over) => {
    expect(await check(requestParams(over))).toEqual({
      kind: 'refused',
      message: CONNECTION_REFUSED,
    })
  })

  it('judges the client at the time it is given', async () => {
    const expiring = fakeClient({ ...CLIENT, expiresAt: new Date('2026-12-14T00:00:00.000Z') })
    const { clients } = inMemoryOAuthStores({ clients: [expiring] })
    const at = (now: string) =>
      checkAuthorization(clients, SITE, requestParams(), new Headers(), new Date(now))
    expect((await at('2026-12-13T23:59:59.000Z')).kind).toBe('ok')
    expect(await at('2026-12-14T00:00:01.000Z')).toEqual({
      kind: 'refused',
      message: CONNECTION_REFUSED,
    })
  })

  it('sends a malformed request back to the tool, signed by this site', async () => {
    const url = errorOf(await check(requestParams({ code_challenge: undefined })))
    expect(url.origin + url.pathname).toBe(CLIENT.redirectUris[0])
    expect(url.searchParams.get('error')).toBe('invalid_request')
    expect(url.searchParams.get('iss')).toBe(SITE.origin)
    expect(url.searchParams.get('state')).toBe('state-1')
  })

  it('refuses a resource other than the MCP address', async () => {
    const url = errorOf(await check(requestParams({ resource: 'https://other.test/api/mcp' })))
    expect(url.searchParams.get('error')).toBe('invalid_target')
  })

  it('answers invalid_scope when nothing asked for is allowed', async () => {
    const url = errorOf(await check(requestParams({ scope: 'publish' })))
    expect(url.searchParams.get('error')).toBe('invalid_scope')
    expect(url.searchParams.get('iss')).toBe(SITE.origin)
  })

  it('stops a connection past its limit, and lets it on once the window has passed', async () => {
    const from = new Headers({ 'x-forwarded-for': '198.51.100.25' })
    for (let i = 0; i < OAUTH_REQUEST_LIMIT.perConnection; i++) {
      expect((await check(requestParams(), from)).kind).toBe('ok')
    }
    expect(await check(requestParams(), from)).toEqual({ kind: 'too-many' })
    const later = new Date(NOW.getTime() + OAUTH_REQUEST_LIMIT.windowMs + 1)
    expect((await check(requestParams(), from, later)).kind).toBe('ok')
  })
})
