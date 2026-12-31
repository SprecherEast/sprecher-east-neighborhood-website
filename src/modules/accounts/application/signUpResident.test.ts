import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BackgroundTasks, HumanVerifier } from '@/platform/lib'
import { queuedBackgroundTasks } from '@/platform/lib/testing/queuedBackgroundTasks'

import type { SignUpStore } from '../domain/signUpPorts'
import { VERIFICATION_RESENDS } from '../domain/verificationResends'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { signUpResident } from './signUpResident'

// Sign-up (#1884) on the in-memory store of accounts, held to the same contract as Payload's: the
// same answer for a new and a taken address, the cleanup after a create that failed on the store's
// side, and the resend of a lost link after the answer, one at a time for one address.

const ADA = { email: 'ada@example.com', password: 'ada-password-1' }
const PENDING = { email: 'pending@example.com', password: 'pending-password-1', confirmed: false }
const newcomer = (email: string) => ({
  name: 'New Neighbor',
  email,
  newPassword: 'newcomer-password-1',
  confirmPassword: 'newcomer-password-1',
})
const request = { token: 'robot-check-token', ip: '203.0.113.7' }
const passes: HumanVerifier = { isEnabled: () => true, verify: async () => ({ ok: true }) }

let store: InMemoryAccountStore

// Each test starts in a fresh hour, so the sign-up limits count only its requests
let hour = 0
beforeEach(() => {
  hour += 2
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 18, hour) })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  store = inMemoryAccountStore([ADA, PENDING])
})
afterEach(() => {
  vi.useRealTimers()
})

const signUp = (signUps: SignUpStore, email: string, background: BackgroundTasks) =>
  signUpResident(signUps, () => new Date(), newcomer(email), request, passes, background)

describe('signUpResident', () => {
  it('answers the same for a new and a taken address, and mails only the new one', async () => {
    const background = queuedBackgroundTasks()
    for (const email of ['new@example.com', ADA.email]) {
      expect(await signUp(store.signUps, email, background)).toEqual({ ok: true })
    }

    expect(store.signUps.lastConfirmationLink('new@example.com')).not.toBeNull()
    await background.runAll()
    // A confirmed account gets no link, and nothing is logged
    expect(store.signUps.lastConfirmationLink(ADA.email)).toBeNull()
    expect(background.failed).toEqual([])
    expect(console.error).not.toHaveBeenCalled()
  })

  it('resends the link of an unconfirmed account after the answer, asking for a password', async () => {
    const background = queuedBackgroundTasks()

    expect(await signUp(store.signUps, PENDING.email, background)).toEqual({ ok: true })

    expect(background.queued).toEqual(['Sign-up verification resend'])
    expect(store.signUps.lastConfirmationLink(PENDING.email)).toBeNull()
    await background.runAll()
    const token = store.signUps.lastConfirmationLink(PENDING.email) ?? ''
    expect(await store.signUps.findPendingConfirmation(token)).toMatchObject({ setsPassword: true })
  })

  it('counts and stores a resend at the moment it runs, not when the sign-up came in (#1904)', async () => {
    const resend = vi.spyOn(store.signUps, 'resendConfirmationLink')
    const background = queuedBackgroundTasks()
    await signUp(store.signUps, PENDING.email, background)

    const runsAt = new Date(Date.now() + 30_000)
    vi.setSystemTime(runsAt)
    await background.runAll()

    expect(resend).toHaveBeenCalledExactlyOnceWith(PENDING.email, runsAt)
  })

  it('removes only what was made since the robot check passed, read after it (#1904)', async () => {
    const removeUnfinished = vi.fn(async () => {})
    const verifiedAt = new Date(Date.now() + 2_000)
    // The robot check takes a while, as Turnstile's answer does
    const slowCheck: HumanVerifier = {
      isEnabled: () => true,
      verify: async () => {
        vi.setSystemTime(verifiedAt)
        return { ok: true }
      },
    }
    const failing: SignUpStore = {
      ...store.signUps,
      createGuestAccount: async () => {
        throw new TypeError('Mail down')
      },
      removeUnfinished,
    }

    await signUpResident(
      failing,
      () => new Date(),
      newcomer('new@example.com'),
      request,
      slowCheck,
      queuedBackgroundTasks(),
    )

    expect(removeUnfinished).toHaveBeenCalledExactlyOnceWith('new@example.com', verifiedAt)
  })

  it('stops resending at the cap, saying so in the log only', async () => {
    const background = queuedBackgroundTasks()
    for (let i = 0; i <= VERIFICATION_RESENDS.perWindow; i++) {
      expect(await signUp(store.signUps, PENDING.email, background)).toEqual({ ok: true })
    }
    await background.runAll()

    expect(console.warn).toHaveBeenCalledWith('Sign-up verification resend capped for an account')
  })

  it('removes the account a failed sign-up stored, logging only the error’s name', async () => {
    // The store keeps the account, then fails to mail its link
    const failing: SignUpStore = {
      ...store.signUps,
      async createGuestAccount(account) {
        await store.signUps.createGuestAccount(account)
        throw new TypeError('Mail down for new@example.com')
      },
    }
    const background = queuedBackgroundTasks()

    expect(await signUp(failing, 'new@example.com', background)).toEqual({ ok: true })

    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Sign-up failed on the server (TypeError)',
    )
    expect(background.queued).toEqual([])
    // The address is free again
    expect(await signUp(store.signUps, 'new@example.com', background)).toEqual({ ok: true })
    expect(background.queued).toEqual([])
  })

  it('still answers the same when removing the failed account fails too', async () => {
    const down = async (): Promise<never> => {
      throw new TypeError('Database down')
    }
    const failing: SignUpStore = {
      ...store.signUps,
      createGuestAccount: down,
      removeUnfinished: down,
    }

    expect(await signUp(failing, 'new@example.com', queuedBackgroundTasks())).toEqual({ ok: true })

    expect(console.error).toHaveBeenLastCalledWith(
      'Sign-up cleanup failed on the server (TypeError)',
    )
  })

  it('runs resends for one address one after another, even when they start at once', async () => {
    let running = 0
    let mostAtOnce = 0
    // A store whose resend takes a while, as a read and a write to a database do
    const slow: SignUpStore = {
      ...store.signUps,
      async resendConfirmationLink(email, now) {
        mostAtOnce = Math.max(mostAtOnce, ++running)
        await new Promise((resolve) => setTimeout(resolve, 5))
        running -= 1
        return store.signUps.resendConfirmationLink(email, now)
      },
    }
    const handedOff: Array<() => Promise<unknown>> = []
    const background: BackgroundTasks = { run: (_name, work) => handedOff.push(work) }

    await signUp(slow, PENDING.email, background)
    await signUp(slow, PENDING.email, background)
    // Next may run both pieces of after-work at once
    await Promise.all(handedOff.map((work) => work()))

    expect(handedOff).toHaveLength(2)
    expect(mostAtOnce).toBe(1)
  })

  it('refuses a failed robot check before the store is asked', async () => {
    const background = queuedBackgroundTasks()
    const fails: HumanVerifier = {
      isEnabled: () => true,
      verify: async () => ({ ok: false, reason: 'missing-token' }),
    }

    expect(
      await signUpResident(
        store.signUps,
        () => new Date(),
        newcomer('new@example.com'),
        request,
        fails,
        background,
      ),
    ).toEqual({ ok: false, failure: 'robot-check' })

    expect(store.signUps.lastConfirmationLink('new@example.com')).toBeNull()
  })
})
