import {
  queuedBackgroundTasks,
  type QueuedBackgroundTasks,
} from '@/platform/lib/testing/queuedBackgroundTasks'
import {
  recordingEmailSender,
  type RecordingEmailSender,
} from '@/platform/lib/testing/recordingEmailSender'

import type { AddPasskeyPorts } from '../application/addPasskey'
import type { RegistrationAnswer } from '../domain/addPasskey'
import type { AccountId } from '../domain/ids'
import type { SeedAccount } from './accountStoreContract'
import { signInAs } from './contract/fixtures'
import { inMemoryAccountStore, type InMemoryAccountStore } from './inMemoryAccountStore'
import { newChallenge, TEST_RELYING_PARTY } from './passkeyFixtures'
import { scriptedPasskeyCeremony, type ScriptedPasskeyCeremony } from './scriptedPasskeyCeremony'

/**
 * The world the two steps of adding a passkey run in on the fakes (#1314, #1891), shared by
 * `application/addPasskey.start.test.ts` and `application/addPasskey.finish.test.ts`: the
 * in-memory store of accounts with its passkeys, challenges and sessions, the scripted ceremony,
 * the kernel's recording email sender and queued background tasks, and a relying party that is on
 * until a test switches it off. No module is mocked; the real library and real Payload are in
 * `addPasskey.payload.test.ts`.
 */
export type AddPasskeyWorld = {
  store: InMemoryAccountStore
  ceremony: ScriptedPasskeyCeremony
  emails: RecordingEmailSender
  /** The background tasks port the use case is given: the note waits here until the answer is out */
  background: QueuedBackgroundTasks
  /** The ports as the composition root binds them, on the fakes above. */
  ports: AddPasskeyPorts
  /** The challenges `answerFor` issued, oldest first. */
  readonly issued: string[]
  /** Turns passkeys off, as an unset switch or an unusable site address does. */
  switchOff(): void
  /** Signs `account` in in the browser the store answers, now; gives its id. */
  signIn(account: { email: string; password: string }): Promise<AccountId>
  /**
   * Issues an adding challenge for `account` in the browser the store answers, as asking for the
   * options does, and gives a browser's answer to it.
   */
  answerFor(account: AccountId, credentialId?: string): Promise<RegistrationAnswer>
}

/** The moment the tests run at. */
export const NOW = new Date('2026-11-19T12:00:00.000Z')

/** A store holding `seed`, with passkeys on and nobody signed in. */
export function addPasskeyWorld(seed: SeedAccount[]): AddPasskeyWorld {
  const store = inMemoryAccountStore(seed)
  const ceremony = scriptedPasskeyCeremony()
  const emails = recordingEmailSender()
  let on = true
  const { passkeys, challenges, sessions } = store
  const relyingParty = () => (on ? TEST_RELYING_PARTY : null)
  const issued: string[] = []

  return {
    store,
    ceremony,
    emails,
    background: queuedBackgroundTasks(),
    ports: { passkeys, challenges, ceremony, sessions, relyingParty, emails },
    issued,
    switchOff() {
      on = false
    },
    signIn: (account) =>
      signInAs({ store, sessions, useBrowser: store.useBrowser }, 'first', account),
    async answerFor(account, credentialId) {
      const challenge = newChallenge()
      issued.push(challenge)
      await challenges.issue({ purpose: 'add', challenge, account, now: new Date() })
      return ceremony.answerTo(challenge, TEST_RELYING_PARTY, credentialId)
    },
  }
}
