import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RECENT_SIGN_IN_WINDOW_MS } from '../domain/signInSession'

// Disconnecting Google from the account page (#1353, decision 0020) against fakes of the data
// layer: the order of the checks, what each refusal answers, and that only the session's own
// account is ever changed.

const data = vi.hoisted(() => ({
  getSignInSession: vi.fn(),
  unlinkSubject: vi.fn(),
  sendEmailToAccount: vi.fn(),
  after: [] as Array<() => unknown>,
}))
vi.mock('next/server', () => ({ after: (run: () => unknown) => data.after.push(run) }))
vi.mock('../data/session', () => ({ getSignInSession: data.getSignInSession }))
vi.mock('../data/socialAccounts', () => ({ unlinkSubject: data.unlinkSubject }))
vi.mock('../data/accountEmail', () => ({ sendEmailToAccount: data.sendEmailToAccount }))

import { disconnectGoogle } from './disconnectGoogle'

const NOW = new Date('2026-12-05T12:00:00.000Z')
const session = {
  accountId: 7,
  email: 'ada@example.com',
  signedInAt: new Date(NOW.getTime() - 60_000),
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  for (const fn of Object.values(data)) if (typeof fn === 'function') fn.mockReset()
  data.after.length = 0
  data.getSignInSession.mockResolvedValue(session)
  data.unlinkSubject.mockResolvedValue(true)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('disconnectGoogle', () => {
  it('clears the session’s own Google link, then sends the note after the response', async () => {
    expect(await disconnectGoogle()).toEqual({ ok: true })
    expect(data.unlinkSubject).toHaveBeenCalledExactlyOnceWith(7, 'google')
    expect(data.sendEmailToAccount).not.toHaveBeenCalled()
    await data.after[0]?.()
    const [to, email] = data.sendEmailToAccount.mock.calls[0] ?? []
    expect(to).toBe('ada@example.com')
    expect(email.subject).toBe('Google was disconnected from your account')
    expect(email.text).toContain('Dec 5, 2026, 6:00 AM CST')
  })

  it('asks for a fresh sign-in when there is no session, and changes nothing', async () => {
    data.getSignInSession.mockResolvedValue(null)
    expect(await disconnectGoogle()).toEqual({ ok: false, failure: 'sign-in-again' })
    expect(data.unlinkSubject).not.toHaveBeenCalled()
  })

  it('asks for a fresh sign-in when the sign-in is too old, or its time unknown', async () => {
    for (const signedInAt of [new Date(NOW.getTime() - RECENT_SIGN_IN_WINDOW_MS - 1), null]) {
      data.getSignInSession.mockResolvedValue({ ...session, signedInAt })
      expect(await disconnectGoogle()).toEqual({ ok: false, failure: 'sign-in-again' })
    }
    expect(data.unlinkSubject).not.toHaveBeenCalled()
  })

  it('fails with no note when the account had no Google link to clear', async () => {
    data.unlinkSubject.mockResolvedValue(false)
    expect(await disconnectGoogle()).toEqual({ ok: false, failure: 'failed' })
    expect(data.after).toHaveLength(0)
  })

  it('answers the one failure when the data layer throws', async () => {
    data.unlinkSubject.mockRejectedValue(new Error('db down'))
    expect(await disconnectGoogle()).toEqual({ ok: false, failure: 'failed' })
    expect(data.after).toHaveLength(0)
  })

  it('keeps the disconnect when the note fails to send', async () => {
    data.sendEmailToAccount.mockRejectedValue(new Error('smtp down'))
    expect(await disconnectGoogle()).toEqual({ ok: true })
    await expect(data.after[0]?.()).resolves.toBeUndefined()
  })
})
