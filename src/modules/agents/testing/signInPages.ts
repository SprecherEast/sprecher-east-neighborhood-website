import type { SiteAddresses } from '../domain/oauth/types'
import { fakeConsentTickets } from './fakeConsent'
import { fakeClient, inMemoryOAuthStores } from './inMemoryOAuthStores'

/*
 * What the sign-in pages' use-case tests share (#1925): one registered client on the fakes, this
 * site's addresses, and a complete authorization request for that client, as an AI tool sends it.
 */

export const SITE: SiteAddresses = {
  origin: 'https://sprechereast.test',
  resource: 'https://sprechereast.test/api/mcp',
}
export const NOW = new Date('2026-12-13T12:00:00.000Z')
export const AGENT_ID = '20'
export const CLIENT = fakeClient({ clientId: 'mcp_pages', agentId: AGENT_ID })

/** A complete request for `CLIENT`, with `over` changing or removing (`undefined`) a parameter. */
export const requestParams = (over: Record<string, string | undefined> = {}) => ({
  response_type: 'code',
  client_id: CLIENT.clientId,
  redirect_uri: CLIENT.redirectUris[0],
  code_challenge: 'c'.repeat(43),
  code_challenge_method: 'S256',
  state: 'state-1',
  resource: SITE.resource,
  scope: 'read suggest',
  ...over,
})

/** The fakes the pages run on: `CLIENT` and its agent account, named unless `agentName` is null. */
export function pageStores({ agentName = 'scout' }: { agentName?: string | null } = {}) {
  const stores = inMemoryOAuthStores({
    clients: [CLIENT],
    agentIds: [AGENT_ID],
    names: agentName === null ? {} : { [AGENT_ID]: agentName },
  })
  return { clients: stores.clients, accounts: stores.accounts, tickets: fakeConsentTickets() }
}
