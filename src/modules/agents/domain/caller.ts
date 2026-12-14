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
