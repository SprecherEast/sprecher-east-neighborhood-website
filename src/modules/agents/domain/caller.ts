import type { ItemId } from '@/platform/lib'

import type { Credential, Scope } from './scopes'

/**
 * Who is calling (#1930): the agent account a request acts as, the scopes its credential holds and
 * how it signed in. The edge builds it from the credential the server checked (`cms/scopes.ts`) and
 * hands it to a use case as a value, so nothing a tool argument says can set or widen it.
 */
export type Caller = {
  /** The agent account the credential acts as. */
  id: ItemId
  /** The scopes the server recorded for this request; none when it recorded none. */
  scopes: readonly Scope[]
  /**
   * How the credential signed in, or `null` when the server recorded none: a save that did not come
   * through the MCP address's check, such as the review-item hook a report's own write runs.
   */
  credential: Credential | null
}

/**
 * Whether the caller is the owner's own connection (#1659), the only one that may act on his word:
 * a credential holding `publish` that signed in with OAuth, since an API key has no person behind
 * it, whatever its scopes. No caller, or one the server recorded no credential for, is not.
 */
export const isOwnersConnection = <Connection extends Pick<Caller, 'scopes' | 'credential'>>(
  caller: Connection | null,
): caller is Connection =>
  caller !== null && caller.scopes.includes('publish') && caller.credential === 'oauth'
