import type { AccountHousekeeping } from '../domain/ports'
import type { HeldAccounts } from './heldAccounts'
import type { InMemoryPasskeyChallenges } from './inMemoryPasskeyChallenges'
import type { InMemoryPasskeyStore } from './inMemoryPasskeyStore'
import type { InMemoryPendingLinks } from './inMemoryPendingLinks'

/*
 * The checks and clean-up of the CMS hooks and retention tasks, in memory (#1902), the adapter's
 * `housekeepingFor`, held to the storage port's contract (`contract/housekeeping.ts`) like the
 * Payload adapter: on the in-memory store's accounts (`heldAccounts.ts`), passkeys, challenges and
 * Google's parked answers. An address is looked up in any case, as Payload's forgot password looks
 * it up, and kept only as stored, as an exact match on Payload's lowercase addresses answers.
 */

/** What the housekeeping reads and deletes: the parts of one in-memory store. */
export type HousekeptParts = {
  accounts: HeldAccounts
  passkeys: InMemoryPasskeyStore
  challenges: InMemoryPasskeyChallenges
  pendingLinks: InMemoryPendingLinks
}

export function inMemoryHousekeeping(parts: HousekeptParts): AccountHousekeeping {
  const { accounts, passkeys, challenges, pendingLinks } = parts
  return {
    isFirstAccount: async () => accounts.all().length === 0,
    isAwaitingConfirmation: async (email) => accounts.byEmail(email)?.confirmed === false,
    async addressesWithAccounts(emails) {
      const stored = new Set(accounts.all().map(({ email }) => email))
      return new Set(emails.filter((email) => stored.has(email)))
    },
    async forgetPasskeysOf(account) {
      passkeys.removeAllOf(account)
      challenges.removeAllOf(account)
    },
    deleteExpiredChallenges: async (now) => challenges.removeExpired(now),
    deleteExpiredLinkRequests: async (now) => pendingLinks.removeExpired(now),
  }
}
