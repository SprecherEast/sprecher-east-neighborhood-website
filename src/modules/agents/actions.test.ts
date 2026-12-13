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
  const tickets = fakeConsentTickets()
  return {
    agentsAdapter: {
      storage: async () => ({}),
      viewers: () => fakeViewers({ id: '1', role: 'admin' }),
      consentTickets: () => tickets,
    },
  }
})
vi.mock('./application/oauth/decideConsent', () => ({ decideConsent: mocks.decideConsent }))

import { decideConnectionForm } from './actions'
import { CONNECTION_REFUSED } from './domain/oauth/constants'

/**
 * The approval as a form's action (#1501): the choice is the pressed button's value, the viewer is
 * read from the request's own headers and the ticket checked by the adapter's tickets (#1925).
 */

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
      expect.objectContaining({ accepts: expect.any(Function) }),
      input.request,
      input.ticket,
      decision,
      { id: '1', role: 'admin' },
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
      expect.anything(),
      input.request,
      input.ticket,
      'approve',
      null,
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
