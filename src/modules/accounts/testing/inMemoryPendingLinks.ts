import { PENDING_LINK_TTL_MS } from '../domain/googleLink'
import type { PendingLink, PendingLinks } from '../domain/ports'

/*
 * Google's answers parked for the password step, in memory, for the use-case tests (#1896), the
 * adapter's `pendingLinks`, held to the storage port's contract (`contract/pendingLinks.ts`) like
 * the Payload adapter: the stored answer and the browser's copy are two things, as the row and
 * the signed cookie are there. A take uses up the browser's copy first, then the answer, only
 * while it is unused and within its lifetime.
 */

type Parked = { link: PendingLink; expires: number; used: boolean }

export type InMemoryPendingLinks = PendingLinks & {
  /**
   * Parks Google's answer for this browser at `now`, as the sign-in callback does when an account
   * already uses its address; a later park replaces this browser's copy.
   */
  park(link: PendingLink, now: Date): void
}

/** Answers tied to the browser `browser()` names at each call. */
export function inMemoryPendingLinks(browser: () => string): InMemoryPendingLinks {
  const parked: Parked[] = []
  // Each browser's copy: which answer it holds, and until when, as the signed cookie says
  const copies = new Map<string, { index: number; expires: number }>()

  /** This browser's answer, while its copy and the answer are both within their lifetime. */
  function thisBrowsers(now: Date): Parked | null {
    const copy = copies.get(browser())
    if (!copy || copy.expires <= now.getTime()) return null
    const answer = parked[copy.index]
    return answer && !answer.used && answer.expires > now.getTime() ? answer : null
  }

  return {
    park(link, now) {
      const expires = now.getTime() + PENDING_LINK_TTL_MS
      parked.push({ link: { ...link }, expires, used: false })
      copies.set(browser(), { index: parked.length - 1, expires })
    },

    isOpenForThisBrowser: async (now) => thisBrowsers(now) !== null,

    async takeForThisBrowser(now) {
      const answer = thisBrowsers(now)
      copies.delete(browser())
      if (!answer) return null
      answer.used = true
      return { ...answer.link }
    },
  }
}
