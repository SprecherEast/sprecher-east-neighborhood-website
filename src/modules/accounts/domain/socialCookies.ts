// The cookie a sign-in with a provider uses (#188, decision 0020), and what a flow is. It is
// signed (`data/signedValue.ts`), HttpOnly, SameSite=Lax and Secure in production.

import type { AccountId } from './ids'
import type { SocialProvider } from './socialSignIn'

/**
 * The flow cookie: what the start of a sign-in made (`state`, a PKCE verifier, a `nonce`), read
 * back by the callback in the same browser and then cleared. `Path=/` and `__Host-` prefixed where cookies are Secure, ten minutes.
 */
export const SOCIAL_FLOW_COOKIE = 'sprecher-east-social-flow'
export const SOCIAL_FLOW_TTL_MS = 10 * 60 * 1000

export type SocialFlow = {
  provider: SocialProvider
  state: string
  codeVerifier: string
  nonce: string
  /**
   * The account a signed-in neighbor started this flow from, to connect Google to it (#1338), or
   * null for a sign-in. Signed with the rest, so the callback can't be pointed at another account.
   */
  linkAccountId: AccountId | null
}

/** The purpose of the key the pending-link cookie is signed with, apart from the flow's. */
export const SOCIAL_LINK_KEY_PURPOSE = 'social-link'

// The pending-link cookie is the flow's own, set again once Google's answer is checked and an
// account already uses its verified email, signed under `SOCIAL_LINK_KEY_PURPOSE`. What each
// cookie holds, as the store writes it, is `data/cookieContents.ts` (#1908).

/**
 * The cookie's name where it can be `__Host-` prefixed: browsers accept that prefix only on a
 * Secure cookie with `Path=/` and no `Domain`, so a sibling subdomain can't set one (decision 0020).
 */
export const hostCookieName = (name: string, secure: boolean) => (secure ? `__Host-${name}` : name)
