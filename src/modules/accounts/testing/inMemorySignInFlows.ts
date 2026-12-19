import type { SignInFlows } from '../domain/ports'
import { SOCIAL_FLOW_TTL_MS, type SocialFlow } from '../domain/socialCookies'

/*
 * The sign-ins each browser started, in memory, for the use-case tests (#1898), the adapter's
 * `signInFlows`, held to the storage port's contract (`contract/signInFlows.ts`) like the Payload
 * adapter: a browser holds one flow, as it holds one signed cookie there, for the flow's lifetime,
 * and taking it uses the copy up whatever it answers.
 */

/** Flows tied to the browser `browser()` names at each call. */
export function inMemorySignInFlows(browser: () => string): SignInFlows {
  const copies = new Map<string, { flow: SocialFlow; expires: number }>()

  return {
    async rememberInThisBrowser(flow, now) {
      copies.set(browser(), { flow: { ...flow }, expires: now.getTime() + SOCIAL_FLOW_TTL_MS })
    },

    async takeFromThisBrowser(now) {
      const copy = copies.get(browser())
      copies.delete(browser())
      return copy && copy.expires > now.getTime() ? { ...copy.flow } : null
    },
  }
}
