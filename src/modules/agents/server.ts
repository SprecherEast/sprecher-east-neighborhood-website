// Server-only entry: the OAuth sign-in for MCP clients (#1501), for the consent page, the token
// address and the discovery routes in src/app, and the components the page renders. It binds the
// use cases to the Payload adapter (decision 0026 §1.4 and §3.2): the request's headers, the clock
// and this site's addresses are read here, at the edge, and passed in (#1925, #1926).
import 'server-only'

import { headers } from 'next/headers'

import type { Viewer } from '@/platform/lib'
import { getServerSideURL } from '@/platform/lib/getURL'
import { logServerFailure } from '@/platform/service'

import type { RawParams } from './domain/oauth/authorizeRequest'
import { siteAddressesOf } from './domain/oauth/resource'
import type { AuthorizationServer } from './domain/ports'
import { agentsAdapter } from './data/adapter'
import * as pages from './application/oauth/beginAuthorization'
import * as token from './application/oauth/exchangeToken'

/** This site's address and the MCP address, from the configured server address */
const siteAddresses = () => siteAddressesOf(getServerSideURL())

/** What the approval page reads, on this request's store */
async function approvalStores(): Promise<pages.ApprovalStores> {
  const storage = await agentsAdapter.storage()
  const { clients, accounts } = agentsAdapter.oauthStores(storage)
  return { clients, accounts, tickets: agentsAdapter.consentTickets(storage) }
}

/** The account signed in on this request, or null: nobody on a visit from another site. */
export async function getViewer(): Promise<Viewer | null> {
  const storage = await agentsAdapter.storage()
  return agentsAdapter.viewers(storage).viewerOf(await headers())
}

/** The first page of a connection: who is asking, and the way on to the approval. */
export async function continueAuthorization(params: RawParams, requestHeaders: Headers) {
  const { clients } = agentsAdapter.oauthStores(await agentsAdapter.storage())
  return pages.continueAuthorization(clients, siteAddresses(), params, requestHeaders, new Date())
}

/** The approval page, for `viewer` (`getViewer`). */
export async function beginAuthorization(
  params: RawParams,
  requestHeaders: Headers,
  viewer: Viewer | null,
) {
  const stores = await approvalStores()
  return pages.beginAuthorization(
    stores,
    siteAddresses(),
    params,
    requestHeaders,
    viewer,
    new Date(),
  )
}

/**
 * The authorization server's exchange for the MCP address, on this request's store, which it
 * reaches only when the use case asks for it: the token address's own refusals read no store, as
 * before (#1926).
 */
const tokenExchangeFor = (resource: string): Pick<AuthorizationServer, 'exchange'> => ({
  exchange: async (form) =>
    agentsAdapter.authorizationServer(await agentsAdapter.storage(), resource).exchange(form),
})

/** An unexpected failure of the token address, by the class name the server reported alone. */
function logTokenFailure(failure: string) {
  const named = new Error()
  named.name = failure
  logServerFailure('OAuth token request', named)
}

/** The token address: the route's form fields and the request's headers. */
export async function exchangeToken(
  form: Record<string, string | string[] | undefined>,
  requestHeaders: Headers,
) {
  const site = siteAddresses()
  return token.exchangeToken(
    { authorizationServer: tokenExchangeFor(site.resource) },
    site,
    form,
    requestHeaders,
    () => new Date(),
    logTokenFailure,
  )
}

export { ConnectionPage, type ConnectionPageProps } from './ui/ConnectionPage'
export { ConnectionNotice } from './ui/ConnectionNotice'
export { ConsentCard } from './ui/ConsentCard'
export { ContinueCard } from './ui/ContinueCard'
