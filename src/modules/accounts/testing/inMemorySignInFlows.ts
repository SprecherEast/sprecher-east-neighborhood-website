import type { SignInFlows } from '../domain/ports'
import { SOCIAL_FLOW_TTL_MS } from '../domain/socialCookies'
import { type BrowserProviderCopies, takeCopy } from './browserProviderCopies'

/*
 * The sign-ins each browser started, in memory, for the use-case tests (#1898), the adapter's
 * `signInFlows`, held to the storage port's contract (`contract/signInFlows.ts`) like the Payload
 * adapter: a browser holds one flow, as it holds one signed cookie there, for the flow's lifetime,
 * and taking it uses the copy up whatever it answers. The copy is the one a parked answer uses
 * too (`browserProviderCopies.ts`), so a flow replaces a parked answer and taking one ends it.
 */

/** Flows tied to the browser `browser()` names at each call, kept in the shared `copies`. */
export function inMemorySignInFlows(
  browser: () => string,
  copies: BrowserProviderCopies,
): SignInFlows {
  return {
    async rememberInThisBrowser(flow, now) {
      const expires = now.getTime() + SOCIAL_FLOW_TTL_MS
      copies.set(browser(), { holds: 'flow', flow: { ...flow }, expires })
    },

    async takeFromThisBrowser(now) {
      const copy = takeCopy(copies, browser())
      return copy?.holds === 'flow' && copy.expires > now.getTime() ? { ...copy.flow } : null
    },
  }
}
