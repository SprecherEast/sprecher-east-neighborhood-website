import type { AccountId } from '../domain/ids'
import type { PasskeyChallenges } from '../domain/passkeyPorts'
import { type ChallengePurpose, toChallengeExpiry } from '../domain/passkeys'
import { forgetRows } from './forgetRows'

/*
 * In-memory passkey challenges for the use-case tests (#1891), the adapter's `challenges`, held to
 * the storage port's contract (`contract/challenges.ts`) like the Payload adapter: the stored
 * challenge and the browser's copy are two things, as the row and the signed cookie are there. A
 * take uses up the browser's copy first, then the challenge, only while it is unused, for its
 * purpose and within its lifetime.
 */

type Issued = {
  purpose: ChallengePurpose
  challenge: string
  account: AccountId | null
  expires: number
  used: boolean
}

export type InMemoryPasskeyChallenges = PasskeyChallenges & {
  /** Forgets the challenges issued for `account` (`inMemoryHousekeeping.ts`). */
  removeAllOf(account: AccountId): void
  /** Forgets the challenges whose time ran out before `now`, and says how many. */
  removeExpired(now: Date): number
}

/** Challenges tied to the browser `browser()` names at each call. */
export function inMemoryPasskeyChallenges(browser: () => string): InMemoryPasskeyChallenges {
  // A forgotten challenge leaves a gap (`forgetRows`)
  const issued: (Issued | undefined)[] = []
  // Each browser's copy: which challenge it holds, and until when, as the signed cookie says
  const copies = new Map<string, { index: number; expires: number }>()

  return {
    removeAllOf(account) {
      forgetRows(issued, (challenge) => challenge.account === account)
    },

    removeExpired: (now) => forgetRows(issued, ({ expires }) => expires < now.getTime()),

    async issue({ purpose, challenge, account, now }) {
      const expires = toChallengeExpiry(now).getTime()
      issued.push({ purpose, challenge, account, expires, used: false })
      copies.set(browser(), { index: issued.length - 1, expires })
    },

    async takeForThisBrowser({ purpose, now }) {
      const copy = copies.get(browser())
      copies.delete(browser())
      if (!copy || copy.expires <= now.getTime()) return null
      const taken = issued[copy.index]
      if (!taken || taken.used || taken.purpose !== purpose || taken.expires <= now.getTime()) {
        return null
      }
      taken.used = true
      return { challenge: taken.challenge, account: taken.account }
    },
  }
}
