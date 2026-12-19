import { isStoredId, toItemId, toStoredId } from '@/platform/payload/storedId'

import type { SocialFlow } from '../domain/socialCookies'
import { parseSocialProvider } from '../domain/socialSignIn'

// What the signed cookies hold, as the store writes and reads them (#1338, decision 0021): a flow's
// checks, a passkey challenge's row and a parked Google answer's row. The rows and an account a
// flow connects Google to are kept as the stored ids they always were, so a cookie written before
// the core's ids became text (#1908) reads the same; the core gets the account as its own id.
// Pure: signing is `signedValue.ts`, the cookies themselves `authCookies.ts`.

/** A flow as the cookie keeps it: the account it connects Google to as the stored id. */
export type FlowCookieData = Omit<SocialFlow, 'linkAccountId'> & { linkAccountId: number | null }

/**
 * A flow as its cookie keeps it. The account a link flow connects to is one the store gave, so it
 * always reads back; one that doesn't throws rather than turn the link flow into a sign-in.
 */
export function toFlowCookieData(flow: SocialFlow): FlowCookieData {
  if (flow.linkAccountId === null) return { ...flow, linkAccountId: null }
  const linkAccountId = toStoredId(flow.linkAccountId)
  if (linkAccountId === null) throw new Error('A link flow names no account')
  return { ...flow, linkAccountId }
}

/** A signed flow cookie's data as a flow, or null when it isn't one. */
export function toSocialFlow(data: Record<string, unknown> | null): SocialFlow | null {
  if (!data) return null
  const provider = parseSocialProvider(data.provider)
  const { state, codeVerifier, nonce } = data
  if (!provider || typeof state !== 'string' || typeof codeVerifier !== 'string') return null
  if (typeof nonce !== 'string') return null
  const { linkAccountId } = data
  if (linkAccountId === undefined || linkAccountId === null) {
    return { provider, state, codeVerifier, nonce, linkAccountId: null }
  }
  if (!isStoredId(linkAccountId)) return null
  return { provider, state, codeVerifier, nonce, linkAccountId: toItemId(linkAccountId) }
}

/**
 * The pending record a signed cookie's data names, or null when it isn't one (#1338). It carries
 * only the stored record's row (`pid`), never the Google id or the email.
 */
export const toPendingLinkId = (data: Record<string, unknown> | null): number | null =>
  data && isStoredId(data.pid) ? data.pid : null

/** The challenge row a signed cookie's data names, or null when it isn't a row's identifier. */
export const toChallengeId = (data: Record<string, unknown> | null): number | null =>
  data && isStoredId(data.cid) ? data.cid : null
