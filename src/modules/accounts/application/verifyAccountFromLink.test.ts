import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { HumanVerifier } from '@/platform/lib'

import type { SignUpStore } from '../domain/ports'
import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { verifyAccountFromLink } from './verifyAccountFromLink'

// Confirming an account from its link (#1886) on the in-memory store of accounts, held to the same
// contract as Payload's: the button and the robot check first (#303), a link that works once, a
// resent link that asks for a password (#289), and "already confirmed" when pressed again (#391).

const NEWCOMER = { name: 'New Neighbor', email: 'newcomer@example.com', newPassword: 'first-pw-1' }
const CHOSEN = 'chosen-password-1'
const UNKNOWN_LINK = '0123456789abcdef0123456789abcdef01234567'

/** A robot check that is on and passes only the token "human". */
const checkOn: HumanVerifier = {
  isEnabled: () => true,
  verify: async (token) => (token === 'human' ? { ok: true } : { ok: false, reason: 'bad' }),
}

let store: InMemoryAccountStore
let signUps: InMemoryAccountStore['signUps']

beforeEach(() => {
  vi.restoreAllMocks()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  store = inMemoryAccountStore([])
  signUps = store.signUps
})

/** Signs the newcomer up, optionally resends the link, and answers the link last mailed. */
async function mailedLink({ resent = false } = {}): Promise<string> {
  await signUps.createGuestAccount(NEWCOMER)
  if (resent) await signUps.resendConfirmationLink(NEWCOMER.email, new Date())
  return signUps.lastConfirmationLink(NEWCOMER.email) ?? ''
}

const press = (token: string, extra: { newPassword?: string } = {}, robot = 'human') =>
  verifyAccountFromLink(signUps, { token, ...extra }, robot, checkOn)

const signIn = (password: string) =>
  store.signIn({ email: NEWCOMER.email, password, rememberMe: false })

describe('verifyAccountFromLink', () => {
  it('confirms nothing without a robot-check token that passes (#303)', async () => {
    const token = await mailedLink()
    for (const robot of [null, 'bot']) {
      expect(await verifyAccountFromLink(signUps, { token }, robot, checkOn)).toEqual({
        ok: false,
        failure: 'robot-check',
      })
    }
    expect(await signUps.findPendingConfirmation(token)).not.toBeNull()
  })

  it('confirms the link once the robot check passes, and the account can sign in', async () => {
    const token = await mailedLink()
    expect(await press(token)).toEqual({ ok: true })
    expect(await signIn(NEWCOMER.newPassword)).toBe('signed-in')
  })

  it('skips the check while it is off (no keys configured)', async () => {
    const token = await mailedLink()
    const checkOff: HumanVerifier = { isEnabled: () => false, verify: vi.fn() }
    expect(await verifyAccountFromLink(signUps, { token }, null, checkOff)).toEqual({ ok: true })
    expect(checkOff.verify).not.toHaveBeenCalled()
  })

  it('answers an unknown link as a dead link, and logs nothing', async () => {
    expect(await press(UNKNOWN_LINK)).toEqual({ ok: false, failure: 'invalid-link' })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('says already-verified when the same link is pressed again (#391)', async () => {
    const token = await mailedLink()
    await press(token)
    expect(await press(token)).toEqual({ ok: false, failure: 'already-verified' })
  })

  it('still confirms when remembering the link fails, and logs only the error’s name', async () => {
    const token = await mailedLink()
    vi.spyOn(signUps, 'rememberConfirmedLink').mockRejectedValue(new TypeError('db'))
    expect(await press(token)).toEqual({ ok: true })
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Recording a used verification link failed on the server (TypeError)',
    )
    // Without the record, the link pressed again reads as a dead one
    expect(await press(token)).toEqual({ ok: false, failure: 'invalid-link' })
  })

  it('answers a failure on the store’s side as a server error, logging only its name', async () => {
    const token = await mailedLink()
    vi.spyOn(signUps, 'confirm').mockRejectedValue(new RangeError('down'))
    expect(await press(token)).toEqual({ ok: false, failure: 'server-error' })
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Account verification failed on the server (RangeError)',
    )
  })
})

// A link resent after a second sign-up opens the account only with a password chosen here (#289)
describe('verifyAccountFromLink: a resent link', () => {
  it('asks for a password first, and leaves the link unused', async () => {
    const token = await mailedLink({ resent: true })
    expect(await press(token)).toEqual({ ok: false, failure: 'needs-password' })
    expect(await signUps.findPendingConfirmation(token)).toMatchObject({ setsPassword: true })
  })

  it('sets the chosen password, then confirms the account', async () => {
    const token = await mailedLink({ resent: true })
    expect(await press(token, { newPassword: CHOSEN })).toEqual({ ok: true })
    expect(await signIn(CHOSEN)).toBe('signed-in')
    store.useBrowser('another')
    expect(await signIn(NEWCOMER.newPassword)).toBe('refused')
  })

  it('confirms nothing when the store refuses the password: the link is dead', async () => {
    const token = await mailedLink({ resent: true })
    const refuses: SignUpStore['setPasswordBeforeConfirming'] = async () => 'invalid-link'
    vi.spyOn(signUps, 'setPasswordBeforeConfirming').mockImplementation(refuses)
    expect(await press(token, { newPassword: CHOSEN })).toEqual({
      ok: false,
      failure: 'invalid-link',
    })
    expect(await signUps.findPendingConfirmation(token)).not.toBeNull()
  })

  it('ignores a password sent with a first link: that account keeps its own', async () => {
    const token = await mailedLink()
    expect(await press(token, { newPassword: CHOSEN })).toEqual({ ok: true })
    expect(await signIn(NEWCOMER.newPassword)).toBe('signed-in')
  })
})
