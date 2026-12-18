import { beforeEach, describe, expect, it, vi } from 'vitest'

import { inMemoryAccountStore, type InMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { getVerificationLinkStatus } from './getVerificationLinkStatus'

// Where a confirmation link stands when its page opens (#391), on the in-memory store of accounts
// held to the same contract as Payload's (#1886). It changes nothing.

const NEWCOMER = { name: 'New Neighbor', email: 'newcomer@example.com', newPassword: 'first-pw-1' }
const UNKNOWN_LINK = '0123456789abcdef0123456789abcdef01234567'

let signUps: InMemoryAccountStore['signUps']

beforeEach(async () => {
  vi.restoreAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  signUps = inMemoryAccountStore([]).signUps
  await signUps.createGuestAccount(NEWCOMER)
})

const mailed = () => signUps.lastConfirmationLink(NEWCOMER.email) ?? ''

describe('getVerificationLinkStatus (#391)', () => {
  it('leaves a link that still waits pending, and changes nothing', async () => {
    const wasConfirmedWith = vi.spyOn(signUps, 'wasConfirmedWith')
    expect(await getVerificationLinkStatus(signUps, mailed())).toBe('pending')
    expect(wasConfirmedWith).not.toHaveBeenCalled()
    expect(await signUps.findPendingConfirmation(mailed())).not.toBeNull()
  })

  it('says a link that confirmed its account is already verified', async () => {
    const token = mailed()
    const pending = await signUps.findPendingConfirmation(token)
    if (!pending) throw new Error('The mailed link should still wait')
    await signUps.confirm(token)
    await signUps.rememberConfirmedLink(pending.account, token)
    expect(await getVerificationLinkStatus(signUps, token)).toBe('already-verified')
  })

  it('says a link no account knows isn’t valid', async () => {
    expect(await getVerificationLinkStatus(signUps, UNKNOWN_LINK)).toBe('invalid')
  })

  it('reads nothing for a token that can’t be one', async () => {
    const find = vi.spyOn(signUps, 'findPendingConfirmation')
    expect(await getVerificationLinkStatus(signUps, ['x'])).toBe('invalid')
    expect(find).not.toHaveBeenCalled()
  })

  it('falls back to the Confirm button when the read fails, logging only the error’s name', async () => {
    vi.spyOn(signUps, 'findPendingConfirmation').mockRejectedValue(new TypeError('db'))
    expect(await getVerificationLinkStatus(signUps, mailed())).toBe('pending')
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Reading a verification link failed on the server (TypeError)',
    )
  })
})
