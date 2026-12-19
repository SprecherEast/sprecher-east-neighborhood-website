import { vi } from 'vitest'

import type { PasskeySignInPorts } from '../application/signInWithPasskey'
import type { AccountId, PasskeyId } from '../domain/ids'
import type { AuthenticationAnswer } from '../domain/signInWithPasskey'
import type { SeedAccount } from './accountStoreContract'
import { ACCOUNTS, AGENT } from './contract/fixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from './inMemoryAccountStore'
import { newChallenge, newPasskey, NOW, TEST_RELYING_PARTY } from './passkeyFixtures'
import { scriptedPasskeyCeremony, type ScriptedPasskeyCeremony } from './scriptedPasskeyCeremony'

/**
 * The world the two steps of signing in with a passkey run in on the fakes (#1315, #1893), for
 * `application/signInWithPasskey.test.ts` and `application/signInWithPasskey.finish.test.ts`: the
 * in-memory store of accounts with its passkeys,
 * challenges and sessions, the scripted ceremony, and a relying party that is on until a test
 * switches it off. No module is mocked; the real library and real Payload are in
 * `signInWithPasskey.payload.test.ts` and `signInWithPasskey.refused.payload.test.ts`.
 */
export type PasskeySignInWorld = {
  store: InMemoryAccountStore
  ceremony: ScriptedPasskeyCeremony
  /** The ports as the composition root binds them, on the fakes above. */
  ports: PasskeySignInPorts
  /** Turns passkeys off, as an unset switch or an unusable site address does. */
  switchOff(): void
  /** Takes this browser's sign-in challenge, as the finishing step would. */
  takeChallengeHere(): Promise<{ challenge: string; account: AccountId | null } | null>
  /**
   * Gives the account that uses the email `owner` (or the account `owner` names) a passkey with
   * this counter, and the user handle adding one makes; signed in nowhere.
   */
  holder(owner: string | { account: AccountId }, counter?: number): Promise<Holder>
  /**
   * Issues a sign-in challenge in the browser the store answers, as asking for the options does,
   * and gives it.
   */
  challenge(): Promise<string>
  /**
   * The answer the holder's device gives to `challenge` (a new one issued in this browser when
   * left out): its credential, its handle unless `userHandle` names another or `null` none, and
   * its counter plus one unless `counter` says.
   */
  answerFor(
    who: Holder,
    over?: { challenge?: string; userHandle?: string | null; counter?: number },
  ): Promise<AuthenticationAnswer>
}

/** An account that holds a passkey: its id, the passkey's id and credential, and its handle. */
export type Holder = {
  account: AccountId
  passkey: PasskeyId
  credentialId: string
  handle: string
  counter: number
}

/** A store holding `seed`, with passkeys on and nobody signed in. */
export function passkeySignInWorld(seed: SeedAccount[]): PasskeySignInWorld {
  const store = inMemoryAccountStore(seed)
  const ceremony = scriptedPasskeyCeremony()
  let on = true
  const { passkeys, challenges, sessions } = store
  const relyingParty = () => (on ? TEST_RELYING_PARTY : null)

  const issue = async () => {
    const challenge = newChallenge()
    await challenges.issue({ purpose: 'sign-in', challenge, account: null, now: new Date() })
    return challenge
  }

  return {
    store,
    ceremony,
    ports: { accounts: store, passkeys, challenges, ceremony, sessions, relyingParty },
    switchOff() {
      on = false
    },
    takeChallengeHere: () => challenges.takeForThisBrowser({ purpose: 'sign-in', now: new Date() }),
    async holder(owner, counter = 0) {
      const account = typeof owner === 'string' ? store.idOf(owner) : owner.account
      const handle = await passkeys.userHandleFor(account)
      const saved = newPasskey(account, { counter })
      const passkey = passkeys.add(saved)
      return { account, passkey, credentialId: saved.credentialId, handle, counter }
    },
    challenge: issue,
    async answerFor(who, { challenge, userHandle = who.handle, counter = who.counter + 1 } = {}) {
      return ceremony.signInAnswer(challenge ?? (await issue()), TEST_RELYING_PARTY, {
        credentialId: who.credentialId,
        userHandle: userHandle ?? undefined,
        counter,
      })
    },
  }
}

/** Ada, Grace, the unconfirmed account and an agent: the accounts the sign-in tests hold. */
export const SIGN_IN_SEED: SeedAccount[] = [...ACCOUNTS, AGENT]

/**
 * A world for one test: the clock stopped at `NOW` and the server's logs silenced (a test reads
 * them through `console.error`). Undo it with `leaveWorld` after each test.
 */
export function enterWorld(): PasskeySignInWorld {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  return passkeySignInWorld(SIGN_IN_SEED)
}

/** Restarts the clock and removes every spy, after `enterWorld`. */
export function leaveWorld(): void {
  vi.useRealTimers()
  vi.restoreAllMocks()
}
