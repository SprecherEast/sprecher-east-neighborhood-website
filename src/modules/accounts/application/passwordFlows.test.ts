import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { HumanVerifier } from '@/platform/lib'
import { queuedBackgroundTasks } from '@/platform/lib/testing/queuedBackgroundTasks'

import type { AccountStore } from '../domain/ports'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { changeOwnPassword } from './changeOwnPassword'
import { requestPasswordReset } from './requestPasswordReset'
import { resetPasswordFromLink } from './resetPasswordFromLink'
import { signInWithPassword } from './signInWithPassword'

// The four password flows (#1838) on the in-memory store of accounts, held to the same contract as
// Payload's: what each answers for each of the store's outcomes, that only the store failing on its
// side is a server error and logged (the error's name only), and that forgot password answers
// before the link goes out.

const ADA = { email: 'ada@example.com', password: 'ada-password-1' }
const NEW = { newPassword: 'a-brand-new-password-1', confirmPassword: 'a-brand-new-password-1' }
let store: InMemoryAccountStore

/** A store whose every step fails on its own side. */
const fail = async (): Promise<never> => {
  throw new TypeError('Database down for ada@example.com')
}
const down: AccountStore = {
  sendResetLink: fail,
  setPasswordFromLink: fail,
  signIn: fail,
  changeOwnPassword: fail,
  signInStanding: fail,
  findByEmail: fail,
  isPasswordFor: fail,
  createConfirmedFromProvider: fail,
  emailOf: fail,
}

const passes: HumanVerifier = { isEnabled: () => true, verify: async () => ({ ok: true }) }
const fails: HumanVerifier = {
  isEnabled: () => true,
  verify: async () => ({ ok: false, reason: 'missing-token' }),
}

// Each test starts in a fresh hour, so the forgot-password limits count only its requests
let hour = 0
beforeEach(() => {
  hour += 2
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 10, hour) })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  store = inMemoryAccountStore([ADA])
})
afterEach(() => {
  vi.useRealTimers()
})

describe('signInWithPassword', () => {
  it('signs in, and gives one failure for every refusal', async () => {
    const as = (password: string) => ({ email: ADA.email, password, rememberMe: false })
    expect(await signInWithPassword(store, as('wrong'))).toEqual({
      ok: false,
      failure: 'wrong-credentials',
    })
    expect(await signInWithPassword(store, as(ADA.password))).toEqual({ ok: true })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('answers a store that failed as a server error, logging only the error’s name', async () => {
    const values = { ...ADA, rememberMe: true }
    expect(await signInWithPassword(down, values)).toEqual({ ok: false, failure: 'server-error' })
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Sign-in failed on the server (TypeError)',
    )
  })
})

describe('resetPasswordFromLink', () => {
  it('sets the password from a mailed link once, then calls the link dead', async () => {
    await store.sendResetLink(ADA.email)
    const values = { token: store.lastResetLink(ADA.email) ?? '', ...NEW }

    expect(await resetPasswordFromLink(store, values)).toEqual({ ok: true })
    expect(await resetPasswordFromLink(store, values)).toEqual({
      ok: false,
      failure: 'invalid-link',
    })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('answers a store that failed as a server error, logging only the error’s name', async () => {
    expect(await resetPasswordFromLink(down, { token: 'link', ...NEW })).toEqual({
      ok: false,
      failure: 'server-error',
    })
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Password reset failed on the server (TypeError)',
    )
  })
})

describe('changeOwnPassword', () => {
  const change = { currentPassword: ADA.password, ...NEW }

  it('asks a visitor to sign in, checks the current password, then changes it', async () => {
    expect(await changeOwnPassword(store, change)).toEqual({ ok: false, failure: 'signed-out' })
    await store.signIn({ ...ADA, rememberMe: false })
    expect(await changeOwnPassword(store, { ...change, currentPassword: 'wrong' })).toEqual({
      ok: false,
      failure: 'wrong-password',
    })
    expect(await changeOwnPassword(store, change)).toEqual({ ok: true })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('answers a store that failed as a server error, logging only the error’s name', async () => {
    expect(await changeOwnPassword(down, change)).toEqual({ ok: false, failure: 'server-error' })
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Password change failed on the server (TypeError)',
    )
  })
})

describe('requestPasswordReset', () => {
  const request = { token: 'robot-check-token', ip: '203.0.113.7' }

  it('answers the same for a known and an unknown address, and sends only after answering', async () => {
    const background = queuedBackgroundTasks()
    for (const email of [ADA.email, 'nobody@example.com']) {
      expect(
        await requestPasswordReset(store, new Date(), { email }, request, passes, background),
      ).toEqual({
        ok: true,
      })
    }
    expect(store.lastResetLink(ADA.email)).toBeNull()

    await background.runAll()
    expect(store.lastResetLink(ADA.email)).not.toBeNull()
    expect(background.failed).toEqual([])
  })

  it('answers the same when the store fails to send, which fails after the answer', async () => {
    const background = queuedBackgroundTasks()
    const values = { email: ADA.email }
    expect(
      await requestPasswordReset(down, new Date(), values, request, passes, background),
    ).toEqual({
      ok: true,
    })
    await background.runAll()
    expect(background.failed).toEqual(['Password reset request'])
  })

  it('refuses a failed robot check and sends nothing', async () => {
    const background = queuedBackgroundTasks()
    const values = { email: ADA.email }
    expect(
      await requestPasswordReset(store, new Date(), values, request, fails, background),
    ).toEqual({
      ok: false,
      failure: 'robot-check',
    })
    expect(background.queued).toEqual([])
  })
})
