import type { AccountId } from '../domain/ids'
import type { ProviderLinks } from '../domain/ports'
import { enabledProviders } from '../domain/socialSignIn'

// What the Google card on the account page shows (#1338, #1895), through the store's provider
// links. Whether Google is switched on is still read from the server's keys here; a later step of
// the Accounts epic moves that read to the edge.

/** What the Google card shows: nothing, the "connected" state, or the button. */
export type GoogleConnection = 'off' | 'connected' | 'available'

/**
 * What the account page's card shows: nothing when Google is off, "connected" when the account
 * has a Google identity, otherwise the button. The account is the page's, from the session.
 */
export async function getGoogleConnection(
  links: Pick<ProviderLinks, 'isLinked'>,
  account: AccountId,
): Promise<GoogleConnection> {
  if (!enabledProviders(process.env).includes('google')) return 'off'
  return (await links.isLinked(account, 'google')) ? 'connected' : 'available'
}
