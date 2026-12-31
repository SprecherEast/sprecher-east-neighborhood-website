import { PENDING_LINK_TTL_MS } from '../domain/googleLink'
import type { PendingLink, PendingLinks } from '../domain/ports'
import {
  type BrowserProviderCopies,
  type BrowserProviderCopy,
  takeCopy,
} from './browserProviderCopies'
import { forgetRows } from './forgetRows'

/*
 * Google's answers parked for the password step, in memory, for the use-case tests (#1896), the
 * adapter's `pendingLinks`, held to the storage port's contract (`contract/pendingLinks.ts`) like
 * the Payload adapter: the stored answer and the browser's copy are two things, as the row and
 * the signed cookie are there. A take uses up the browser's copy first, then the answer, only
 * while it is unused and within its lifetime. The copy is the one a started sign-in uses too
 * (`browserProviderCopies.ts`, #1898), so parking replaces a started flow and taking one ends it.
 */

type Parked = { link: PendingLink; expires: number; used: boolean }

export type InMemoryPendingLinks = PendingLinks & {
  /** Forgets the answers whose time ran out before `now`, and says how many. */
  removeExpired(now: Date): number
}

/** Answers tied to the browser `browser()` names at each call, its copy in the shared `copies`. */
export function inMemoryPendingLinks(
  browser: () => string,
  copies: BrowserProviderCopies,
): InMemoryPendingLinks {
  // A forgotten answer leaves a gap (`forgetRows`)
  const parked: (Parked | undefined)[] = []

  /** The answer `copy` names, while the copy and the answer are both within their lifetime. */
  function answerIn(copy: BrowserProviderCopy | undefined, now: Date): Parked | null {
    if (copy?.holds !== 'parked-answer' || copy.expires <= now.getTime()) return null
    const answer = parked[copy.index]
    return answer && !answer.used && answer.expires > now.getTime() ? answer : null
  }

  return {
    removeExpired: (now) => forgetRows(parked, ({ expires }) => expires < now.getTime()),

    async openForThisBrowser(link, now) {
      const expires = now.getTime() + PENDING_LINK_TTL_MS
      parked.push({ link: { ...link }, expires, used: false })
      copies.set(browser(), { holds: 'parked-answer', index: parked.length - 1, expires })
    },

    isOpenForThisBrowser: async (now) => answerIn(copies.get(browser()), now) !== null,

    async takeForThisBrowser(now) {
      const answer = answerIn(takeCopy(copies, browser()), now)
      if (!answer) return null
      answer.used = true
      return { ...answer.link }
    },
  }
}
