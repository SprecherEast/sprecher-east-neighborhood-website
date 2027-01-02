import type { Payload, PayloadRequest } from 'payload'

import { payloadCategoryStore } from '@/platform/payload/categoryStore'

import { agentAccountsOf } from '../domain/agentAccounts'
import type { AgentsAdapter, OAuthStores } from '../domain/ports'
import { createAuthorizationServer } from './oauth/authorizationServer'
import { payloadFollowUps } from './followUps/followUpStore'
import { nodeLinkCheck } from './links/linkCheck'
import { payloadSiteDocuments } from './links/siteDocuments'
import { payloadClientRegistry, payloadReviewerClients } from './oauth/clients'
import { signedConsentTickets } from './oauth/consentTickets'
import { getOAuthPayload } from './oauth/context'
import { payloadCredentialStore } from './oauth/credentials'
import { payloadRevocations } from './oauth/revocations'
import { randomClientIds } from './oauth/secrets'
import { payloadViewers } from './oauth/viewer'
import { payloadApprovedPictures } from './pictures/approvedPictures'
import { libraryFiles, payloadPictureLibrary } from './pictures/library'
import { payloadPublishRuleSettings } from './publishRule/settings'
import { payloadReviewDecisions, payloadReviewLog } from './reviews/reviewLog'
import { payloadRunLog } from './runs/runLog'

/** The sign-in's two stores on one Payload */
const oauthStores = (payload: Payload): OAuthStores => ({
  clients: payloadClientRegistry(payload),
  credentials: payloadCredentialStore(payload),
})

/** No account is an agent's: what an authorization server given no accounts is told. */
const noAccounts = agentAccountsOf({ find: async () => null })

/*
 * The Payload adapter, as the composition roots bind it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file the entry files may import, exporting one value of the port's `AgentsAdapter`
 * type and nothing else. The authorization server runs the OAuth library on the sign-in's stores
 * and on the accounts the entry file hands it, which this area never reads itself (#1929), and reads
 * the clock here, at the edge (#1924, #1926); the approval page's tickets are signed here
 * with the site's secret, which no use case sees (#1925, #1927), and its viewer is read from the
 * headers the entry files pass (#1925). What an admin's change in Admin does to a client's
 * credentials runs on the request of the hook that asks (#1936). The run log is built on the
 * request of the tool or hook that asks, so it reads and writes as that agent (#1930). The categories are the content base's
 * store, read as a visitor reads them, and the publish rule's settings are read past access, both
 * on the request's Payload (#1933). The review log is kept past access, on the request (#2043),
 * and settled there by the publisher, which also reads the reviewer's clients past access and asks
 * links through the guarded link check on Node's own network (#1976, #2042); it reads a cover's
 * media item past access and matches it against the library's files, read once a pass, and reads
 * where a published page or post of the site lives, for its links to the site (#1976). The approved
 * picture library is read from the release's folder and makes each picture's media item as the
 * server, on the request (#2044, #1935). The follow-ups list is kept past access, on the request of
 * the tool, job or delete that asks (#2284).
 *
 * No `server-only` guard, here or in the data/ files it loads: `cms.ts` binds the run log from it
 * for `payload.config.ts`, which the Payload command line loads outside Next.js (#1881, #1930).
 * Lint still keeps client code from importing data/.
 */
export const agentsAdapter: AgentsAdapter<Payload, PayloadRequest> = {
  storage: getOAuthPayload,
  oauthStores,
  revocationsFor: (req) => payloadRevocations(req.payload, req),
  clientIds: randomClientIds,
  authorizationServer: (payload, resource, accounts = noAccounts) =>
    createAuthorizationServer(
      { ...oauthStores(payload), accounts },
      resource,
      () => new Date(),
    ),
  consentTickets: (payload) => signedConsentTickets(payload.secret),
  viewers: payloadViewers,
  runLogFor: payloadRunLog,
  categories: (payload) => payloadCategoryStore(async () => payload),
  publishRuleSettings: payloadPublishRuleSettings,
  reviewLogFor: payloadReviewLog,
  reviewDecisionsFor: payloadReviewDecisions,
  reviewerClients: payloadReviewerClients,
  linkCheck: () => nodeLinkCheck(),
  pictureLibraryFor: payloadPictureLibrary,
  approvedPicturesFor: (req) => payloadApprovedPictures(req, libraryFiles),
  siteDocuments: payloadSiteDocuments,
  followUpsFor: payloadFollowUps,
}
