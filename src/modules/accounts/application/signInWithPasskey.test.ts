import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PASSKEY_SIGN_IN_LIMITS } from '../domain/requestLimits'
import { TEST_RELYING_PARTY } from '../testing/passkeyFixtures'
import { enterWorld, leaveWorld, type PasskeySignInWorld } from '../testing/passkeySignInFakes'
import { startPasskeySignIn } from './signInWithPasskey'

// Asking for the options to sign in with a passkey on the fakes (#1315, #1893): the in-memory
// store's challenges and the scripted ceremony; the switch, a failure on either side, and the
// per-connection limit. Finishing is in `signInWithPasskey.finish.test.ts`; the real library and
// real Payload are in `signInWithPasskey.payload.test.ts` and
// `signInWithPasskey.refused.payload.test.ts`.

const FAILED = { ok: false, failure: 'failed' }

let w: PasskeySignInWorld
beforeEach(() => {
  w = enterWorld()
})
afterEach(leaveWorld)

describe('startPasskeySignIn', () => {
  it('gives the ceremony’s options, naming no account, with a challenge tied to this browser', async () => {
    const started = await startPasskeySignIn(w.ports, new Date(), '1.2.3.4')
    if (!started.ok) throw new Error(`start gave ${started.failure}`)

    expect(started.options).not.toHaveProperty('allowCredentials')
    expect(w.ceremony.signInRequests).toEqual([TEST_RELYING_PARTY])
    w.store.useBrowser('another')
    expect(await w.takeChallengeHere()).toBeNull()
    w.store.useBrowser('first')
    expect(await w.takeChallengeHere()).toEqual({
      challenge: started.options.challenge,
      account: null,
    })
  })

  it('is refused with the one failure, and the ceremony not called, when the switch is off', async () => {
    w.switchOff()
    expect(await startPasskeySignIn(w.ports, new Date(), null)).toEqual(FAILED)
    expect(w.ceremony.signInRequests).toEqual([])
    expect(await w.takeChallengeHere()).toBeNull()
  })

  it('answers the same fixed failure when the ceremony or the store throws', async () => {
    vi.spyOn(w.ceremony, 'makeAuthenticationOptions').mockRejectedValueOnce(new Error('boom'))
    expect(await startPasskeySignIn(w.ports, new Date(), null)).toEqual(FAILED)
    vi.spyOn(w.store.challenges, 'issue').mockRejectedValueOnce(new Error('db down'))
    expect(await startPasskeySignIn(w.ports, new Date(), null)).toEqual(FAILED)
    expect(await w.takeChallengeHere()).toBeNull()
  })

  it('stores nothing past the per-connection limit, and counts each connection alone', async () => {
    const issue = vi.spyOn(w.store.challenges, 'issue')
    for (let i = 0; i < PASSKEY_SIGN_IN_LIMITS.perConnection; i++) {
      expect((await startPasskeySignIn(w.ports, new Date(), '10.0.0.1')).ok).toBe(true)
    }
    issue.mockClear()
    expect(await startPasskeySignIn(w.ports, new Date(), '10.0.0.1')).toEqual({
      ok: false,
      failure: 'too-many',
    })
    expect(issue).not.toHaveBeenCalled()
    expect((await startPasskeySignIn(w.ports, new Date(), '10.0.0.2')).ok).toBe(true)
  })

  it('has no site-wide count: many connections each within their own limit are all served', async () => {
    expect(PASSKEY_SIGN_IN_LIMITS).not.toHaveProperty('siteWide')
    for (let connection = 0; connection < 700; connection++) {
      const ip = `172.16.${connection >> 8}.${connection & 255}`
      expect((await startPasskeySignIn(w.ports, new Date(), ip)).ok).toBe(true)
    }
  })
})
