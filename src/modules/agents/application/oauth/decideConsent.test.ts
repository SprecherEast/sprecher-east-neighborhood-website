import { describe, expect, it, vi } from 'vitest'

import type { Viewer } from '@/platform/lib'

import type { ConsentRequest } from '../../domain/oauth/consent'
import {
  CONNECTION_REFUSED,
  OAUTH_LIFETIMES,
  REFUSED_DESCRIPTION,
} from '../../domain/oauth/constants'
import type { OAuthClient } from '../../domain/oauth/types'
import { fakeAuthorizationServer } from '../../testing/fakeAuthorizationServer'
import { fakeConsentTickets } from '../../testing/fakeConsent'
import { fakeClient, inMemoryOAuthStores } from '../../testing/inMemoryOAuthStores'
import { AGENT_ID, CLIENT, NOW, SITE } from '../../testing/signInPages'
import { decideConsent, type Decision } from './decideConsent'

/**
 * The approve or deny button (#1501), on the fakes (#1926): everything the page showed is checked
 * again, in the same order, before the authorization server is asked for a code, and what goes
 * back to the tool is a plain OAuth answer on its registered address.
 */

const ADMIN: Viewer = { id: '1', role: 'admin' }
const REQUEST: ConsentRequest = {
  clientId: CLIENT.clientId,
  redirectUri: CLIENT.redirectUris[0] ?? '',
  state: 'state-1',
  codeChallenge: 'c'.repeat(43),
  resource: SITE.resource,
  scope: 'read suggest',
}

function setUp({ client = CLIENT, server = fakeAuthorizationServer() } = {}) {
  const tickets = fakeConsentTickets()
  const { clients } = inMemoryOAuthStores({ clients: [client], agentIds: [AGENT_ID] })
  const findClient = vi.spyOn(clients, 'findClient')
  const ticket = tickets.issue(REQUEST, ADMIN.id, NOW)
  const decide = (
    decision: Decision,
    { viewer = ADMIN, request = REQUEST, at = NOW, given = ticket } = {} as {
      viewer?: Viewer | null
      request?: ConsentRequest
      at?: Date
      given?: string
    },
  ) =>
    decideConsent(
      { clients, tickets, authorizationServer: server },
      SITE,
      request,
      given,
      decision,
      viewer,
      at,
    )
  return { decide, server, findClient, tickets, ticket }
}

const REFUSED = { kind: 'refused', message: CONNECTION_REFUSED }

const query = (url: string) => Object.fromEntries(new URL(url).searchParams)

describe('decideConsent', () => {
  it('asks the authorization server for a code for the agent, the admin and the MCP address', async () => {
    const { decide, server } = setUp()
    const decided = await decide('approve')
    if (decided.kind !== 'redirect') throw new Error('Expected the way back to the tool')
    expect(decided.url.startsWith(`${REQUEST.redirectUri}?`)).toBe(true)
    expect(query(decided.url)).toEqual({ code: 'code-1', state: 'state-1', iss: SITE.origin })
    expect(server.codesAsked).toEqual([
      {
        request: REQUEST,
        grantee: { agentId: AGENT_ID, consentedBy: ADMIN.id, resource: SITE.resource },
      },
    ])
  })

  it('sends a refusal back to the tool when the admin does not allow it, with no code', async () => {
    const { decide, server } = setUp()
    const decided = await decide('deny')
    if (decided.kind !== 'redirect') throw new Error('Expected the way back to the tool')
    expect(query(decided.url)).toEqual({
      error: 'access_denied',
      error_description: 'An admin did not approve the connection.',
      state: 'state-1',
      iss: SITE.origin,
    })
    expect(server.codesAsked).toEqual([])
  })

  it.each<[string, Viewer | null]>([
    ['nobody', null],
    ['an editor', { id: '1', role: 'editor' }],
    ['a resident', { id: '1', role: 'resident' }],
    ['an agent', { id: '1', role: 'agent' }],
  ])('refuses %s before reading anything', async (_who, viewer) => {
    const { decide, server, findClient } = setUp()
    for (const decision of ['approve', 'deny'] as const) {
      expect(await decide(decision, { viewer })).toEqual(REFUSED)
    }
    expect(findClient).not.toHaveBeenCalled()
    expect(server.codesAsked).toEqual([])
  })

  it('checks the ticket before the client, and makes no code without one', async () => {
    const { decide, server, findClient, tickets } = setUp()
    const otherAdmin = tickets.issue(REQUEST, '2', NOW)
    const later = new Date(NOW.getTime() + OAUTH_LIFETIMES.consentSeconds * 1000)
    for (const [given, at] of [
      ['forged', NOW],
      [otherAdmin, NOW],
    ] as const) {
      expect(await decide('approve', { given, at })).toEqual(REFUSED)
    }
    expect(await decide('approve', { at: later })).toEqual(REFUSED)
    expect(await decide('approve', { request: { ...REQUEST, scope: 'read' } })).toEqual(REFUSED)
    expect(findClient).not.toHaveBeenCalled()
    expect(server.codesAsked).toEqual([])
  })

  it.each<[string, Partial<OAuthClient>]>([
    ['switched off', { enabled: false }],
    ['past its expiry at the time given', { expiresAt: NOW }],
    ['no longer registering the address', { redirectUris: ['https://claude.ai/other'] }],
    ['no longer allowing the scopes asked for', { scopes: ['read'] }],
    ['gone', { clientId: 'mcp_other' }],
  ])('refuses a client %s, and makes no code', async (_why, over) => {
    const { decide, server } = setUp({ client: fakeClient({ ...CLIENT, ...over }) })
    expect(await decide('approve')).toEqual(REFUSED)
    expect(await decide('deny')).toEqual(REFUSED)
    expect(server.codesAsked).toEqual([])
  })

  it('judges the client at the time given, not the clock', async () => {
    const expiresAt = new Date(NOW.getTime() + 1000)
    const { decide } = setUp({ client: fakeClient({ ...CLIENT, expiresAt }) })
    expect((await decide('approve')).kind).toBe('redirect')
    vi.useFakeTimers({ now: new Date(expiresAt.getTime() + 60_000) })
    try {
      expect((await decide('approve')).kind).toBe('redirect')
    } finally {
      vi.useRealTimers()
    }
  })

  it('refuses a request the page would no longer pass, whatever its ticket', async () => {
    const request = { ...REQUEST, resource: 'https://sprechereast.test/api/other' }
    const { decide, server, tickets } = setUp()
    const given = tickets.issue(request, ADMIN.id, NOW)
    expect(await decide('approve', { request, given })).toEqual(REFUSED)
    expect(server.codesAsked).toEqual([])
  })

  it.each([
    ['a standard OAuth refusal', 'invalid_request', 'invalid_request', REFUSED_DESCRIPTION],
    [
      'a name that is no standard one',
      'Some library failure',
      'server_error',
      'The server could not finish the sign-in.',
    ],
    ['anything else', 'server_error', 'server_error', 'The server could not finish the sign-in.'],
  ])(
    'tells the tool of %s by name only, on its registered address',
    async (_what, error, code, description) => {
      const server = fakeAuthorizationServer({ refuseCode: { ok: false, error } })
      const decided = await setUp({ server }).decide('approve')
      if (decided.kind !== 'redirect') throw new Error('Expected the way back to the tool')
      expect(decided.url.startsWith(`${REQUEST.redirectUri}?`)).toBe(true)
      expect(query(decided.url)).toEqual({
        error: code,
        error_description: description,
        state: 'state-1',
        iss: SITE.origin,
      })
    },
  )
})
