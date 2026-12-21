import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CHALLENGE_TTL_MS } from '../domain/passkeys'
import type { AuthenticationAnswer } from '../domain/signInWithPasskey'
import { ADA, AGENT, GRACE, lockOut, UNCONFIRMED } from '../testing/contract/fixtures'
import {
  NEVER_GIVEN_ACCOUNT,
  newChallenge,
  newCredentialId,
  newPasskey,
  NOW,
  OTHER_USER_HANDLE,
  TEST_RELYING_PARTY,
} from '../testing/passkeyFixtures'
import {
  enterWorld,
  leaveWorld,
  passkeySignInWorld,
  SIGN_IN_SEED,
  type Holder,
  type PasskeySignInWorld,
} from '../testing/passkeySignInFakes'
import { finishPasskeySignIn } from './signInWithPasskey'

// Finishing a sign-in with a passkey on the fakes (#1315, #1893): the in-memory store of accounts
// with its passkeys, challenges and sessions, and the scripted ceremony; what each refusal answers
// and what a good answer does. Asking for the options is in `signInWithPasskey.test.ts`; the real
// library and real Payload are in `signInWithPasskey.payload.test.ts` and
// `signInWithPasskey.refused.payload.test.ts`.

const FAILED = { ok: false, failure: 'failed' }
const HOURS_3 = 3 * 60 * 60 * 1000

let w: PasskeySignInWorld
beforeEach(() => {
  w = enterWorld()
})
afterEach(leaveWorld)

describe('finishPasskeySignIn', () => {
  const finish = (answer: AuthenticationAnswer, rememberMe = false) =>
    finishPasskeySignIn(w.ports, new Date(), { answer, rememberMe })
  const signedInHere = async () => (await w.store.sessions.current())?.id ?? null

  it('signs in the passkey’s owner only, after recording the use, and says so', async () => {
    const ada = await w.holder(ADA.email, 4)
    const grace = await w.holder(GRACE.email)
    const recordUse = vi.spyOn(w.store.passkeys, 'recordUse')
    const startFor = vi.spyOn(w.store.sessions, 'startFor')
    const challenge = await w.challenge()

    expect(await finish(await w.answerFor(ada, { challenge }))).toEqual({ ok: true })

    expect(await signedInHere()).toBe(ada.account)
    expect(w.ceremony.checks).toEqual([{ challenge, relyingParty: TEST_RELYING_PARTY }])
    expect(await w.store.passkeys.find(ada.passkey)).toMatchObject({ counter: 5, lastUsedAt: NOW })
    expect(await w.store.passkeys.find(grace.passkey)).toMatchObject({
      counter: 0,
      lastUsedAt: null,
    })
    expect(startFor).toHaveBeenCalledExactlyOnceWith(ada.account, { rememberMe: false })
    expect(recordUse.mock.invocationCallOrder[0]).toBeLessThan(
      startFor.mock.invocationCallOrder[0] as number,
    )
    expect(await w.takeChallengeHere()).toBeNull()
  })

  it('passes "Keep me signed in" on to the session, which then outlasts a short one', async () => {
    const ada = await w.holder(ADA.email)
    const startFor = vi.spyOn(w.store.sessions, 'startFor')

    expect(await finish(await w.answerFor(ada), true)).toEqual({ ok: true })

    expect(startFor).toHaveBeenCalledExactlyOnceWith(ada.account, { rememberMe: true })
    vi.setSystemTime(NOW.getTime() + HOURS_3)
    expect(await signedInHere()).toBe(ada.account)
  })

  it('takes the challenge from this browser before anything else, so a failed answer uses it up', async () => {
    const ada = await w.holder(ADA.email)
    const challenge = await w.challenge()
    const unknown = { ...ada, credentialId: newCredentialId() }

    expect(await finish(await w.answerFor(unknown, { challenge }))).toEqual(FAILED)

    expect(await finish(await w.answerFor(ada, { challenge }))).toEqual(FAILED)
    expect(await signedInHere()).toBeNull()
  })

  /** Each case arranges the world around Ada's passkey (counter 4) and gives the answer to send. */
  const refused: Array<[string, (ada: Holder) => Promise<AuthenticationAnswer>]> = [
    [
      'the switch is off',
      async (ada) => {
        const answer = await w.answerFor(ada)
        w.switchOff()
        return answer
      },
    ],
    [
      'this browser holds no challenge',
      async (ada) => {
        const answer = await w.answerFor(ada)
        w.store.useBrowser('another')
        return answer
      },
    ],
    [
      'the challenge expired',
      async (ada) => {
        const answer = await w.answerFor(ada)
        vi.setSystemTime(NOW.getTime() + CHALLENGE_TTL_MS + 1)
        return answer
      },
    ],
    [
      'the challenge was made for adding a passkey',
      async (ada) => {
        const challenge = newChallenge()
        const now = new Date()
        await w.store.challenges.issue({ purpose: 'add', challenge, account: ada.account, now })
        return w.answerFor(ada, { challenge })
      },
    ],
    [
      'no passkey has that credential ID',
      (ada) => w.answerFor({ ...ada, credentialId: newCredentialId() }),
    ],
    [
      'the ceremony refuses the answer, made for another challenge',
      async (ada) => {
        await w.challenge()
        return w.answerFor(ada, { challenge: newChallenge() })
      },
    ],
    [
      'the ceremony refuses a counter that is not above the stored one',
      (ada) => w.answerFor(ada, { counter: ada.counter }),
    ],
    [
      'the owner is gone',
      async () => w.answerFor(await w.holder({ account: NEVER_GIVEN_ACCOUNT })),
    ],
    [
      'the owner is locked',
      async (ada) => {
        await lockOut(w.store, ADA.email)
        return w.answerFor(ada)
      },
    ],
    ['the owner is not verified', async () => w.answerFor(await w.holder(UNCONFIRMED.email))],
    ['the owner is an agent', async () => w.answerFor(await w.holder(AGENT.email))],
    [
      'the answer’s user handle is another account’s',
      async (ada) => w.answerFor(ada, { userHandle: (await w.holder(GRACE.email)).handle }),
    ],
    ['the answer names no user handle', (ada) => w.answerFor(ada, { userHandle: null })],
    [
      'the owner has no stored user handle',
      async () => {
        const account = w.store.idOf(GRACE.email)
        const saved = newPasskey(account)
        const passkey = w.store.passkeys.add(saved)
        const { credentialId } = saved
        return w.answerFor({
          account,
          passkey,
          credentialId,
          handle: OTHER_USER_HANDLE,
          counter: 0,
        })
      },
    ],
    [
      'the counter did not go up although it should have (two sign-ins at once)',
      (ada) => {
        // The other sign-in records the same counter just before this one does
        const { recordUse } = w.store.passkeys
        vi.spyOn(w.store.passkeys, 'recordUse').mockImplementation(async (...use) => {
          await recordUse(...use)
          return recordUse(...use)
        })
        return w.answerFor(ada)
      },
    ],
    [
      'recording the use fails',
      (ada) => {
        vi.spyOn(w.store.passkeys, 'recordUse').mockRejectedValue(new Error('db down'))
        return w.answerFor(ada)
      },
    ],
    [
      'starting the session fails',
      (ada) => {
        vi.spyOn(w.store.sessions, 'startFor').mockRejectedValue(new Error('boom'))
        return w.answerFor(ada)
      },
    ],
  ]

  it.each(refused)('gives the one fixed failure when %s', async (_name, make) => {
    const answer = await make(await w.holder(ADA.email, 4))
    expect(await finish(answer)).toEqual(FAILED)
  })

  it.each(refused.filter(([name]) => !name.includes('starting the session')))(
    'starts no session when %s',
    async (_name, make) => {
      const startFor = vi.spyOn(w.store.sessions, 'startFor')
      const answer = await make(await w.holder(ADA.email, 4))
      await finish(answer)
      expect(startFor).not.toHaveBeenCalled()
      expect(await signedInHere()).toBeNull()
    },
  )

  it('gives every refusal the same answer, so none says which check failed or whether an account exists', async () => {
    const answers = new Set<string>()
    for (const [, make] of refused) {
      vi.setSystemTime(NOW)
      w = passkeySignInWorld(SIGN_IN_SEED)
      answers.add(JSON.stringify(await finish(await make(await w.holder(ADA.email, 4)))))
    }
    expect([...answers]).toEqual([JSON.stringify(FAILED)])
  })

  it('lets a synced passkey that reports zero through when the counter stays zero', async () => {
    const ada = await w.holder(ADA.email, 0)
    expect(await finish(await w.answerFor(ada, { counter: 0 }))).toEqual({ ok: true })
    expect(await signedInHere()).toBe(ada.account)
  })

  it('logs only a fixed name, never the answer, the challenge or a key, when something throws', async () => {
    const ada = await w.holder(ADA.email)
    const challenge = await w.challenge()
    const answer = await w.answerFor(ada, { challenge })
    const { signature } = answer.response
    const stored = await w.store.passkeys.find(ada.passkey)
    vi.spyOn(w.store.sessions, 'startFor').mockRejectedValue(
      new Error(`challenge ${challenge} ${signature} ${stored?.publicKey}`),
    )

    await finish(answer)

    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(logged).not.toContain(signature)
    expect(logged).not.toContain(challenge)
    expect(logged).not.toContain(stored?.publicKey)
  })
})
