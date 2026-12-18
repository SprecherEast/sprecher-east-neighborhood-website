import type { AccountId } from '../domain/ids'
import type { NewPasskey } from '../domain/passkeys'

// The passkeys tests save, on any store: pure, so the in-memory fake and the tests against
// Payload (`passkeyStore.ts`) make them the same way (#1890).

let made = 0

/** A passkey to save for an account, with a credential ID no other call makes. */
export function newPasskey(accountId: AccountId, over: Partial<NewPasskey> = {}): NewPasskey {
  const n = ++made
  return {
    accountId,
    credentialId: `credential-${n}`,
    publicKey: `public-key-${n}`,
    counter: 0,
    transports: ['internal', 'hybrid'],
    deviceType: 'multiDevice',
    backedUp: true,
    label: 'My phone',
    ...over,
  }
}
