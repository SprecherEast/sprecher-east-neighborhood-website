import { describe, expect, it, vi } from 'vitest'

import {
  OAUTH_REQUEST_LIMIT,
  REFUSED_DESCRIPTION,
  TOKEN_ANSWER_HEADERS,
  TOO_MANY_REQUESTS,
} from '../../domain/oauth/constants'
import type { Exchanged } from '../../domain/ports'
import { fakeAuthorizationServer } from '../../testing/fakeAuthorizationServer'
import { NOW, SITE } from '../../testing/signInPages'
import { exchangeToken } from './exchangeToken'

/**
 * The token address (#1501), on the fake authorization server (#1926): its own refusals come
 * before the server is asked, only plain OAuth names leave, nothing is cached, an unexpected
 * failure is logged by its class name alone, and the time is the caller's.
 */

const GRANT = { grant_type: 'refresh_token', client_id: 'mcp_a', refresh_token: 'sea_r' }

/** A connection of its own per test, since the limit is counted across the file */
let lastIp = 0
const connection = () => new Headers({ 'x-forwarded-for': `203.0.113.${++lastIp}` })

function setUp({
  refuse,
  accessExpiresAt = new Date(NOW.getTime() + 3600 * 1000),
  clock = () => NOW,
}: {
  refuse?: Extract<Exchanged, { ok: false }>
  accessExpiresAt?: Date | null
  clock?: () => Date
} = {}) {
  const server = fakeAuthorizationServer({ refuseExchange: refuse, accessExpiresAt })
  const log = vi.fn()
  const headers = connection()
  const exchange = (form: Record<string, string | string[] | undefined> = GRANT) =>
    exchangeToken({ authorizationServer: server }, SITE, form, headers, clock, log)
  return { exchange, server, log }
}

describe('exchangeToken', () => {
  it('trades the form for tokens, as a bearer answer nothing may keep', async () => {
    const { exchange, server, log } = setUp()
    expect(await exchange()).toEqual({
      status: 200,
      headers: TOKEN_ANSWER_HEADERS,
      body: {
        access_token: 'sea_access-1',
        token_type: 'Bearer',
        expires_in: 3600,
        refresh_token: 'sea_refresh-1',
        scope: 'read suggest',
      },
    })
    expect(server.formsAsked).toEqual([GRANT])
    expect(log).not.toHaveBeenCalled()
  })

  it('counts expires_in from the time read once the tokens are made, never below 0', async () => {
    const ticks = [NOW, new Date(NOW.getTime() + 2500)]
    const later = setUp({ clock: () => ticks.shift() ?? NOW })
    expect((await later.exchange()).body).toMatchObject({ expires_in: 3597 })
    for (const accessExpiresAt of [null, new Date(NOW.getTime() - 5000)]) {
      expect((await setUp({ accessExpiresAt }).exchange()).body).toMatchObject({ expires_in: 0 })
    }
  })

  it('passes the form on as sent, with a resource that is the MCP address', async () => {
    const { exchange, server } = setUp()
    const form = { ...GRANT, resource: SITE.resource }
    expect((await exchange(form)).status).toBe(200)
    expect(server.formsAsked).toEqual([form])
  })

  it.each<[string, Record<string, string | string[] | undefined>, number, string, string]>([
    [
      'a field sent twice',
      { ...GRANT, client_id: ['mcp_a', 'mcp_b'] },
      400,
      'invalid_request',
      'Send each field once.',
    ],
    [
      'another grant',
      { ...GRANT, grant_type: 'client_credentials' },
      400,
      'unsupported_grant_type',
      'Use authorization_code or refresh_token.',
    ],
    [
      'no grant',
      { client_id: 'mcp_a' },
      400,
      'unsupported_grant_type',
      'Use authorization_code or refresh_token.',
    ],
    [
      'another resource',
      { ...GRANT, resource: 'https://sprechereast.test/api/graphql' },
      400,
      'invalid_target',
      `The resource must be ${SITE.resource}.`,
    ],
  ])('refuses %s itself, without the server', async (_what, form, status, error, description) => {
    const { exchange, server } = setUp()
    expect(await exchange(form)).toEqual({
      status,
      headers: TOKEN_ANSWER_HEADERS,
      body: { error, error_description: description },
    })
    expect(server.formsAsked).toEqual([])
  })

  it.each([
    [400, 'invalid_grant', 'The grant is not valid.'],
    [401, 'invalid_client', REFUSED_DESCRIPTION],
    [400, 'invalid_request', REFUSED_DESCRIPTION],
  ])('passes on a %i %s refusal by name only', async (status, error, description) => {
    const { exchange, log } = setUp({ refuse: { ok: false, status, error } })
    expect(await exchange()).toEqual({
      status,
      headers: TOKEN_ANSWER_HEADERS,
      body: { error, error_description: description },
    })
    expect(log).not.toHaveBeenCalled()
  })

  it('answers anything unexpected as a server error, and logs only its class name', async () => {
    const { exchange, log } = setUp({ refuse: { ok: false, failure: 'TypeError' } })
    expect(await exchange()).toEqual({
      status: 500,
      headers: TOKEN_ANSWER_HEADERS,
      body: {
        error: 'server_error',
        error_description: 'The server could not finish the request.',
      },
    })
    expect(log).toHaveBeenCalledExactlyOnceWith('TypeError')
  })

  it('limits each connection, counted at the time given, before anything else', async () => {
    let at = NOW
    const { exchange, server } = setUp({ clock: () => at })
    for (let i = 0; i < OAUTH_REQUEST_LIMIT.perConnection; i++) await exchange()
    expect(await exchange()).toEqual({
      status: 429,
      headers: TOKEN_ANSWER_HEADERS,
      body: { error: 'invalid_request', error_description: TOO_MANY_REQUESTS },
    })
    expect(server.formsAsked).toHaveLength(OAUTH_REQUEST_LIMIT.perConnection)
    at = new Date(NOW.getTime() + OAUTH_REQUEST_LIMIT.windowMs + 1)
    expect((await exchange()).status).toBe(200)
  })
})
