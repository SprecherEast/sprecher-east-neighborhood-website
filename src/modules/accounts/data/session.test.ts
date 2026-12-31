import type * as PayloadModule from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The users collection's own auth settings, unlike Payload's defaults in every field, so a cookie
// named or scoped from anything else (a copy, a default) fails here
const authConfig = vi.hoisted(() => ({
  cookies: { sameSite: 'Strict', secure: true, domain: 'example.test' },
  tokenExpiration: 600,
}))
const edges = vi.hoisted(() => ({ auth: vi.fn() }))

vi.mock('payload', async (importActual) => ({
  ...(await importActual<typeof PayloadModule>()),
  getPayload: async () => ({
    auth: edges.auth,
    collections: { users: { config: { auth: authConfig } } },
    config: { cookiePrefix: 'site' },
  }),
  logoutOperation: vi.fn(),
  createLocalReq: async () => ({}),
}))
vi.mock('@payload-config', () => ({ default: {} }))

import { inMemoryWebRequest } from '@/platform/lib/testing/inMemoryWebRequest'

import { resident } from '../testing/actionEdges'
import { testAccountId } from '../testing/ids'
import { endSession, getCurrentUser } from './session'

// The request each call answers: the cookie jar of the Web request port
const web = inMemoryWebRequest()

beforeEach(() => {
  for (const fn of Object.values(edges)) fn.mockReset()
  web.reset()
})

describe('getCurrentUser', () => {
  it('answers the account Payload signed in, with only its id, address, name and role', async () => {
    edges.auth.mockResolvedValue({ user: resident })
    expect(await getCurrentUser(web)).toEqual({
      id: testAccountId(resident.id),
      email: resident.email,
      name: resident.name,
      role: resident.role,
    })
  })

  it('answers nobody for a visitor', async () => {
    edges.auth.mockResolvedValue({ user: null })
    expect(await getCurrentUser(web)).toBeNull()
  })

  // An MCP API key sent as a header authenticates as the key document itself (#336)
  it('answers nobody for an API key acting as itself', async () => {
    edges.auth.mockResolvedValue({ user: { id: 3, collection: 'payload-mcp-api-keys' } })
    expect(await getCurrentUser(web)).toBeNull()
  })

  it('asks Payload about the headers of the request it is given', async () => {
    edges.auth.mockResolvedValue({ user: null })
    web.sent = new Headers({ authorization: 'JWT abc' })
    await getCurrentUser(web)
    const [{ headers }] = edges.auth.mock.calls[0] as [{ headers: Headers }]
    expect(headers.get('authorization')).toBe('JWT abc')
  })
})

describe('endSession', () => {
  it('clears the auth cookie by the name, domain and path Payload gives it', async () => {
    edges.auth.mockResolvedValue({ user: null })
    await endSession(web)
    expect(web.answered).toEqual([
      {
        name: 'site-token',
        value: '',
        domain: 'example.test',
        path: '/',
        secure: true,
        expires: new Date(0),
      },
    ])
  })
})
