import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  decideConsent: vi.fn(),
  headers: new Headers({ 'sec-fetch-site': 'same-origin' }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
}))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: async () => mocks.headers }))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
vi.mock('./data/adapter', async () => {
  const { fakeConsentTickets, fakeViewers } = await import('./testing/fakeConsent')
  const { inMemoryOAuthStores } = await import('./testing/inMemoryOAuthStores')
  const { fakeAuthorizationServer } = await import('./testing/fakeAuthorizationServer')
  const tickets = fakeConsentTickets()
  const stores = inMemoryOAuthStores()
  const authorizationServer = fakeAuthorizationServer()
  return {
    agentsAdapter: {
      storage: async () => ({}),
      viewers: () => fakeViewers({ id: '1', role: 'admin' }),
      consentTickets: () => tickets,
      oauthStores: () => stores,
      authorizationServer: () => authorizationServer,
    },
  }
})
vi.mock('./application/oauth/decideConsent', () => ({ decideConsent: mocks.decideConsent }))

import { decideConnectionForm } from './actions'
import { CONNECTION_REFUSED } from './domain/oauth/constants'

/**
 * The approval as a form's action (#1501): the choice is the pressed button's value, the viewer is
 * read from the request's own headers, and the use case gets the adapter's clients, tickets and
 * authorization server, this site's addresses and the time (#1925, #1926).
 */

/** What the action hands the use case before the request: its ports and this site's addresses */
const BOUND = [
  {
    clients: expect.objectContaining({ findClient: expect.any(Function) }),
    tickets: expect.objectContaining({ accepts: expect.any(Function) }),
    authorizationServer: expect.objectContaining({ issueCode: expect.any(Function) }),
  },
  { origin: expect.any(String), resource: expect.stringMatching(/\/api\/mcp$/) },
]

const input = {
  request: {
    clientId: 'mcp_a',
    redirectUri: 'https://claude.ai/cb',
    state: 's',
    codeChallenge: 'c'.repeat(43),
    resource: 'https://example.com/api/mcp',
    scope: 'read',
  },
  ticket: '123.abc',
}
const form = (decision?: string) => {
  const data = new FormData()
  if (decision !== undefined) data.set('decision', decision)
  return data
}

beforeEach(() => {
  mocks.decideConsent.mockReset().mockResolvedValue({ kind: 'refused', message: 'Refused.' })
})

describe('decideConnectionForm', () => {
  it.each(['approve', 'deny'])('decides %s as the pressed button says', async (decision) => {
    await decideConnectionForm(input, null, form(decision))
    expect(mocks.decideConsent).toHaveBeenCalledWith(
      ...BOUND,
      input.request,
      input.ticket,
      decision,
      { id: '1', role: 'admin' },
      expect.any(Date),
    )
  })

  it('reads the viewer from the request, so a press from another site is nobody', async () => {
    mocks.headers = new Headers({ 'sec-fetch-site': 'cross-site' })
    try {
      await decideConnectionForm(input, null, form('approve'))
    } finally {
      mocks.headers = new Headers({ 'sec-fetch-site': 'same-origin' })
    }
    expect(mocks.decideConsent).toHaveBeenCalledWith(
      ...BOUND,
      input.request,
      input.ticket,
      'approve',
      null,
      expect.any(Date),
    )
  })

  it('answers with the refusal, for the page to show', async () => {
    expect(await decideConnectionForm(input, null, form('approve'))).toEqual({
      message: 'Refused.',
    })
  })

  it('sends the browser back to the tool on success', async () => {
    mocks.decideConsent.mockResolvedValue({ kind: 'redirect', url: 'https://claude.ai/cb?code=x' })
    await expect(decideConnectionForm(input, null, form('approve'))).rejects.toThrow(
      'NEXT_REDIRECT https://claude.ai/cb?code=x',
    )
  })

  it.each([
    ['no choice', input, form()],
    ['another choice', input, form('delete')],
    ['no input', undefined, form('approve')],
    ['a string for input', 'approve', form('approve')],
    ['an input with no ticket', { request: input.request }, form('approve')],
  ])('refuses %s without deciding anything', async (_name, bad, data) => {
    expect(await decideConnectionForm(bad, null, data)).toEqual({ message: CONNECTION_REFUSED })
    expect(mocks.decideConsent).not.toHaveBeenCalled()
  })
})
