import type { VerifiedPasskey } from '../domain/addPasskey'
import type { AccountId } from '../domain/ids'
import type { NewPasskey, RelyingParty } from '../domain/passkeys'
import { testPasskeyId } from './ids'

// The values passkey tests use, on any store: pure, so the in-memory fakes, the scripted ceremony
// and the tests against Payload (`passkeyStore.ts`) make them the same way (#1890, #1891).

let made = 0
let challenges = 0

/** A credential ID no other call makes. */
export const newCredentialId = (): string => `credential-${++made}`

/** A ceremony challenge no other call makes. */
export const newChallenge = (): string => `challenge-${++challenges}`

/** The passkey a ceremony verifies for a credential, before it has an account and a label. */
export function verifiedPasskey(
  credentialId: string,
  over: Partial<VerifiedPasskey> = {},
): VerifiedPasskey {
  return {
    credentialId,
    publicKey: `public-key-of-${credentialId}`,
    counter: 0,
    transports: ['internal', 'hybrid'],
    deviceType: 'multiDevice',
    backedUp: true,
    ...over,
  }
}

/** A passkey to save for an account, with a credential ID no other call makes. */
export function newPasskey(accountId: AccountId, over: Partial<NewPasskey> = {}): NewPasskey {
  return { accountId, ...verifiedPasskey(newCredentialId()), label: 'My phone', ...over }
}

/** A passkey id shaped like a store's own that no store ever gave. */
export const NEVER_GIVEN_PASSKEY = testPasskeyId(987_654)

/** The relying party the tests' site address makes: its host as the ID, its address the origin. */
export const TEST_RELYING_PARTY: RelyingParty = {
  id: 'sprecher-east.example',
  origin: 'https://sprecher-east.example',
}
