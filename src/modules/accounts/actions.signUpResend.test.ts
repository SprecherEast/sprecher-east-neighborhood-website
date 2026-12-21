import type * as PayloadModule from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  edges,
  nextHeadersWithEdges,
  nextServerWithEdges,
  payloadWithEdges,
  afterTasks,
  resetEdges,
  robotCheckWithEdges,
  runAfterTasks,
} from './testing/actionEdges'

vi.mock('payload', async (importActual) => payloadWithEdges(await importActual()))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => nextHeadersWithEdges())
vi.mock('next/server', async (importActual) => nextServerWithEdges(await importActual()))
vi.mock('@/platform/turnstile/turnstileVerifier', () => robotCheckWithEdges())

import { signUp } from './actions'
import { accountsAdapter } from './data/adapter'

// Payload's real errors, as its operations throw them
const { ValidationError } = await vi.importActual<typeof PayloadModule>('payload')

// Each test starts in a fresh hour, so the limits only count that test's sign-ups
let hour = 0
beforeEach(() => {
  resetEdges()
  hour += 2
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.UTC(2026, 9, 23, hour))
})
afterEach(() => {
  vi.useRealTimers()
})

const password = 'correct-horse'
const input = {
  name: ' Ana ',
  email: ' Ana@Example.com ',
  newPassword: password,
  confirmPassword: password,
}

const duplicate = () =>
  new ValidationError({
    errors: [{ message: 'A user with the given email is already registered.', path: 'email' }],
  })

// A sign-up for an email whose account isn't verified yet resends its link, up to the cap (#289)
describe('signUp: resending a lost verification link', () => {
  beforeEach(() => {
    edges.create.mockRejectedValue(duplicate())
  })

  it('resends a new verification link to an unverified account, after the answer (#289)', async () => {
    edges.find.mockResolvedValue({
      docs: [{ id: 9, email: 'ana@example.com', _verified: false, verificationResends: 0 }],
    })
    expect(await signUp(input)).toEqual({ ok: true })
    expect(edges.find).not.toHaveBeenCalled()
    await runAfterTasks()

    expect(edges.find).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        collection: 'users',
        where: { email: { equals: 'ana@example.com' } },
        overrideAccess: true,
        showHiddenFields: true,
      }),
    )
    const update = edges.dbUpdateOne.mock.calls[0]?.[0]
    expect(update).toMatchObject({
      collection: 'users',
      id: 9,
      data: {
        verificationResends: 1,
        verificationResendsSince: new Date().toISOString(),
        // Whoever opens the new link chooses the password
        verificationSetsPassword: true,
      },
    })
    const token = update.data._verificationToken
    expect(token).toMatch(/^[0-9a-f]{40}$/)
    // The very email Payload's own verify sends for that token, with the new link (#2107)
    expect(edges.sendEmail).toHaveBeenCalledExactlyOnceWith({
      to: 'ana@example.com',
      ...accountsAdapter.linkEmails.confirm(token),
    })
    expect(edges.sendEmail.mock.calls[0]?.[0]).toMatchObject({
      subject: 'Confirm your email to finish your Sprecher East account',
      html: expect.stringContaining(`/verify-account?token=${token}"`),
    })
  })

  it('stores the resend at the moment it runs, not when the sign-up came in (#1904)', async () => {
    edges.find.mockResolvedValue({
      docs: [{ id: 9, email: 'ana@example.com', _verified: false, verificationResends: 0 }],
    })
    await signUp(input)
    // The resend runs after the answer, which can be a while later
    vi.setSystemTime(Date.now() + 90_000)
    await runAfterTasks()

    expect(edges.dbUpdateOne.mock.calls[0]?.[0].data.verificationResendsSince).toBe(
      new Date().toISOString(),
    )
  })

  it('stops resending after three in three hours, without saying so', async () => {
    edges.find.mockResolvedValue({
      docs: [
        {
          id: 9,
          email: 'ana@example.com',
          _verified: false,
          verificationResends: 3,
          verificationResendsSince: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        },
      ],
    })
    expect(await signUp(input)).toEqual({ ok: true })
    await runAfterTasks()
    expect(edges.sendEmail).not.toHaveBeenCalled()
    expect(edges.dbUpdateOne).not.toHaveBeenCalled()
    expect(console.warn).toHaveBeenCalledWith('Sign-up verification resend capped for an account')
  })

  it('logs only the error’s name when a resend fails', async () => {
    edges.find.mockResolvedValue({ docs: [{ id: 9, email: 'ana@example.com', _verified: false }] })
    edges.dbUpdateOne.mockResolvedValue(undefined)
    edges.sendEmail.mockRejectedValue(new Error('SMTP down for ana@example.com'))
    expect(await signUp(input)).toEqual({ ok: true })
    await runAfterTasks()
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Sign-up verification resend failed on the server (Error)',
    )
  })

  it('runs resends for one address one after another, so two at once can’t pass the cap', async () => {
    // The stored count, as the database holds it between the two resends
    const account = {
      id: 9,
      email: 'ana@example.com',
      _verified: false,
      verificationResends: 2,
      verificationResendsSince: new Date().toISOString(),
    }
    edges.find.mockImplementation(async () => ({ docs: [{ ...account }] }))
    edges.dbUpdateOne.mockImplementation(async ({ data }) => {
      Object.assign(account, data)
    })
    edges.sendEmail.mockResolvedValue(undefined)

    await signUp(input)
    await signUp(input)
    // Next runs both pieces of after-work at once
    await Promise.all(afterTasks.splice(0).map((task) => task()))

    expect(edges.sendEmail).toHaveBeenCalledTimes(1)
    expect(account.verificationResends).toBe(3)
  })
})
