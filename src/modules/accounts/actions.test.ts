import type * as PayloadModule from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  edges,
  nextHeadersWithEdges,
  payloadWithEdges,
  resetEdges,
  resident,
  users,
} from './testing/actionEdges'

vi.mock('payload', async (importActual) => payloadWithEdges(await importActual()))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => nextHeadersWithEdges())

import { getSignedInAccount, signIn, signOut } from './actions'

// Payload's real errors, as its operations throw them
const { APIError, AuthenticationError } = await vi.importActual<typeof PayloadModule>('payload')

const password = 'correct-horse'

beforeEach(resetEdges)

// changePassword: actions.changePassword.test.ts

describe('signIn', () => {
  it('signs in with Payload’s login operation, the trimmed email and the password exactly as typed', async () => {
    edges.login.mockResolvedValue({ user: resident, token: 't' })
    const typed = ' Correct Horse '
    expect(await signIn({ email: ' Ada@example.com ', password: typed })).toEqual({ ok: true })
    expect(edges.login).toHaveBeenCalledExactlyOnceWith({
      collection: 'users',
      data: { email: 'Ada@example.com', password: typed },
    })
    // Then the auth cookie, on this request, from the users collection's auth settings, as
    // Payload's own Next.js helper set it (the whole header: `data/setCookieHeaders.payload.test.ts`)
    expect(edges.setCookie).toHaveBeenCalledExactlyOnceWith(
      'payload-token',
      't',
      expect.objectContaining({ httpOnly: true, path: '/', sameSite: 'lax', secure: false }),
    )
  })

  it('asks for the long sign-in only when the box is ticked, and never after a refusal (#587)', async () => {
    // A refused password stays the same failure, and nothing reads or writes the account's session
    edges.login.mockRejectedValueOnce(new AuthenticationError())
    expect(await signIn({ email: 'a@example.com', password, rememberMe: true })).toEqual({
      ok: false,
      failure: 'wrong-credentials',
    })
    expect(edges.find).not.toHaveBeenCalled()
    expect(edges.dbUpdateOne).not.toHaveBeenCalled()
    expect(edges.setCookie).not.toHaveBeenCalled()
    // Unticked: the account's session is left as Payload made it
    edges.login.mockResolvedValue({ user: resident, token: 't' })
    expect(await signIn({ email: 'a@example.com', password, rememberMe: false })).toEqual({
      ok: true,
    })
    expect(edges.dbUpdateOne).not.toHaveBeenCalled()
  })

  it('refuses input that doesn’t parse like a wrong password, without asking Payload', async () => {
    for (const input of [
      null,
      'x',
      { email: '', password },
      { email: 'a@example.com' },
      { email: 'a@example.com', password, rememberMe: 'yes' },
    ]) {
      expect(await signIn(input)).toEqual({ ok: false, failure: 'wrong-credentials' })
    }
    expect(edges.login).not.toHaveBeenCalled()
  })

  it('gives the same failure for every refusal, and a separate one for a server failure', async () => {
    edges.login.mockRejectedValueOnce(new AuthenticationError())
    expect(await signIn({ email: 'a@example.com', password })).toEqual({
      ok: false,
      failure: 'wrong-credentials',
    })
    edges.login.mockRejectedValueOnce(new APIError('Database down', 500))
    expect(await signIn({ email: 'a@example.com', password })).toEqual({
      ok: false,
      failure: 'server-error',
    })
    // Only the error's name: a database error would carry the email in its message
    expect(console.error).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledWith('Sign-in failed on the server (APIError)')
  })
})

describe('signOut', () => {
  /** The auth cookie is deleted by its own name and path, never another `payload…` cookie. */
  const expectAuthCookieDeleted = () => {
    expect(edges.deleteCookie).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: 'payload-token', path: '/' }),
    )
  }

  it('ends the session in Payload and deletes the auth cookie', async () => {
    edges.auth.mockResolvedValue({ user: resident })
    await signOut()
    expect(edges.logoutOperation).toHaveBeenCalledWith({
      collection: users,
      req: { user: resident },
    })
    expectAuthCookieDeleted()
  })

  it('still deletes the cookie when the session is already gone', async () => {
    edges.auth.mockResolvedValue({ user: null })
    await signOut()
    expect(edges.logoutOperation).not.toHaveBeenCalled()
    expectAuthCookieDeleted()
  })

  it('still deletes the cookie when Payload fails to forget the session', async () => {
    edges.auth.mockResolvedValue({ user: resident })
    edges.logoutOperation.mockRejectedValue(new Error('Database down'))
    await expect(signOut()).rejects.toThrow('Database down')
    expectAuthCookieDeleted()
  })
})

describe('getSignedInAccount', () => {
  it('gives the header only the account’s name and whether it is staff', async () => {
    edges.auth.mockResolvedValue({ user: resident })
    expect(await getSignedInAccount()).toEqual({ name: 'Ada', staff: false })
  })

  it('marks admins and editors as staff with the admin’s address, never sending the role (#378)', async () => {
    for (const role of ['admin', 'editor']) {
      edges.auth.mockResolvedValue({ user: { ...resident, role } })
      expect(await getSignedInAccount()).toEqual({ name: 'Ada', staff: true, adminPath: '/admin' })
    }
    edges.auth.mockResolvedValue({ user: { ...resident, role: 'agent' } })
    expect(await getSignedInAccount()).toEqual({ name: 'Ada', staff: false })
  })

  it('is null for a visitor', async () => {
    edges.auth.mockResolvedValue({ user: null })
    expect(await getSignedInAccount()).toBeNull()
  })
})
