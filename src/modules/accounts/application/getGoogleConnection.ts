import type { AccountId } from '../domain/ids'
import type { ProviderLinks } from '../domain/ports'

// What the Google card on the account page shows (#1338, #1895), through the store's provider
// links. Whether Google is switched on is read from the server's keys by the composition root
// (`server.ts`) and handed in (#1904).

/** What the Google card shows: nothing, the "connected" state, or the button. */
export type GoogleConnection = 'off' | 'connected' | 'available'

/**
 * What the account page's card shows: nothing when Google is off (`googleOn`), "connected" when
 * the account has a Google identity, otherwise the button. The account is the page's, from the
 * session.
 */
export async function getGoogleConnection(
  links: Pick<ProviderLinks, 'isLinked'>,
  googleOn: boolean,
  account: AccountId,
): Promise<GoogleConnection> {
  if (!googleOn) return 'off'
  return (await links.isLinked(account, 'google')) ? 'connected' : 'available'
}
