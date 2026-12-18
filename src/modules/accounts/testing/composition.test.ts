import { describe, expect, it, vi } from 'vitest'

import { nextBackgroundTasks } from '@/platform/service/next'

import { ADA, EDITH } from './contract/fixtures'
import type { InMemoryAccountStore } from './inMemoryAccountStore'

/**
 * The composition root binds the adapters. The Next.js background tasks adapter (#1835): the
 * provider sign-in's finish, which connects Google and sends its note after the answer, gets it
 * from `server.ts`; the route passes only what the request holds. The storage adapter (#1838):
 * `actions.ts` hands the four password flows, sign-up (#1884) and confirming from a link (#1886)
 * the store `data/adapter.ts` exports, here the in-memory one, so every answer below comes from it,
 * and `server.ts` reads a confirmation link's status from the same store. The sessions (#1888):
 * `server.ts` answers who is signed in and gates pages from the adapter's sessions, and
 * `actions.ts` signs out through them and gives staff the adapter's admin address.
 */

const flow = vi.hoisted(() => ({
  finishSocialSignIn: vi.fn(),
  getEnabledSocialProviders: vi.fn(),
  startSocialSignIn: vi.fn(),
}))
vi.mock('../application/socialSignIn', () => flow)
vi.mock('@payload-config', () => ({ default: {} }))

// Where the adapter says its admin opens: not the real one, so the header's link is the adapter's
const ADMIN_PATH = vi.hoisted(() => '/store-admin')
const answered = vi.hoisted(() => [] as Array<() => unknown>)
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/server', () => ({ after: (task: () => unknown) => answered.push(task) }))
vi.mock('../data/adapter', async () => {
  const { inMemoryAccountStore } = await import('./inMemoryAccountStore')
  const { ADA, EDITH } = await import('./contract/fixtures')
  const accounts = inMemoryAccountStore([ADA, EDITH])
  const { signUps, sessions } = accounts
  return { accountsAdapter: { accounts, signUps, sessions, adminPath: ADMIN_PATH } }
})

const server = await import('../server')
const { finishSocialSignIn, getVerificationLinkStatus } = server
const actions = await import('../actions')
// The fake the adapter was replaced with, to read the link it mailed
const accounts = (await import('../data/adapter')).accountsAdapter.accounts as InMemoryAccountStore

describe('server.ts', () => {
  it('finishes a provider sign-in with the Next.js background tasks', async () => {
    flow.finishSocialSignIn.mockResolvedValue('/account?social=linked')

    expect(await finishSocialSignIn('google', '?code=c&state=s', '10.0.0.1')).toBe(
      '/account?social=linked',
    )
    expect(flow.finishSocialSignIn).toHaveBeenCalledExactlyOnceWith(
      'google',
      '?code=c&state=s',
      '10.0.0.1',
      nextBackgroundTasks,
    )
  })
})

describe('actions.ts', () => {
  const NEW = 'a-brand-new-password-1'
  const twice = { newPassword: NEW, confirmPassword: NEW }

  it('runs the password flows on the adapter’s store of accounts', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    expect(await actions.forgotPassword({ email: ADA.email })).toEqual({ ok: true })
    for (const task of answered.splice(0)) await task()
    const token = accounts.lastResetLink(ADA.email) ?? ''
    expect(await actions.resetPassword({ token, ...twice })).toEqual({ ok: true })

    expect(await actions.signIn({ email: ADA.email, password: NEW })).toEqual({ ok: true })
    const change = { currentPassword: NEW, newPassword: ADA.password }
    expect(await actions.changePassword({ ...change, confirmPassword: ADA.password })).toEqual({
      ok: true,
    })
    expect(await actions.signIn({ email: ADA.email, password: ADA.password })).toEqual({ ok: true })
  })

  it('runs sign-up on the adapter’s sign-ups', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    const email = 'newcomer@example.com'
    const values = { name: 'New Neighbor', email, ...twice }

    expect(await actions.signUp(values)).toEqual({ ok: true })

    expect(accounts.signUps.lastConfirmationLink(email)).not.toBeNull()
    expect(await actions.signIn({ email, password: NEW })).toEqual({
      ok: false,
      failure: 'wrong-credentials',
    })
  })

  it('confirms an account from its link on the adapter’s sign-ups, which server.ts reads', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    const email = 'next-door@example.com'
    expect(await actions.signUp({ name: 'Next Door', email, ...twice })).toEqual({ ok: true })
    const token = accounts.signUps.lastConfirmationLink(email) ?? ''

    expect(await getVerificationLinkStatus(token)).toBe('pending')
    expect(await actions.verifyAccount({ token })).toEqual({ ok: true })

    expect(await getVerificationLinkStatus(token)).toBe('already-verified')
    expect(await actions.signIn({ email, password: NEW })).toEqual({ ok: true })
  })
})

describe('the sessions', () => {
  it('answers who is signed in, gates pages and signs out through the adapter’s sessions', async () => {
    await actions.signOut()
    expect(await server.getCurrentUser()).toBeNull()
    expect(await actions.getSignedInAccount()).toBeNull()
    await expect(server.requireUser()).rejects.toThrow('NEXT_REDIRECT')

    const { email, password } = EDITH
    expect(await actions.signIn({ email, password })).toEqual({ ok: true })

    expect(await server.requireRole('admin', 'editor')).toMatchObject({ email, role: 'editor' })
    await expect(server.requireRole('admin')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404')
    expect(await actions.getSignedInAccount()).toEqual({
      name: EDITH.name,
      staff: true,
      adminPath: ADMIN_PATH,
    })

    await actions.signOut()
    expect(await server.getCurrentUser()).toBeNull()
  })
})
