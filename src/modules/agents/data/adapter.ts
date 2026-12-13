import 'server-only'

import type { Payload } from 'payload'

import type { AgentsAdapter, OAuthStores } from '../domain/ports'
import { payloadAgentAccounts, payloadClientRegistry } from './oauth/clients'
import { getOAuthPayload, payloadConsentTickets } from './oauth/context'
import { payloadCredentialStore } from './oauth/credentials'
import { createOAuthModel, type OAuthModel } from './oauth/model'
import { payloadViewers } from './oauth/viewer'

/** The sign-in's three stores on one Payload */
const oauthStores = (payload: Payload): OAuthStores => ({
  clients: payloadClientRegistry(payload),
  credentials: payloadCredentialStore(payload),
  accounts: payloadAgentAccounts(payload),
})

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file the entry files and the authorization server may import, exporting one value
 * of the port's `AgentsAdapter` type and nothing else. The OAuth library's model reads the clock
 * here, at the edge (#1924); the approval page's tickets sign with the site's secret here, and its
 * viewer is read from the headers the entry files pass (#1925).
 */
export const agentsAdapter: AgentsAdapter<Payload, OAuthModel> = {
  storage: getOAuthPayload,
  oauthStores,
  oauthModel: (payload, resource) =>
    createOAuthModel(oauthStores(payload), resource, () => new Date()),
  consentTickets: payloadConsentTickets,
  viewers: payloadViewers,
}
