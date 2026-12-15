import type { Payload } from 'payload'

import type { OauthClient as OAuthClientDoc } from '@/payload-types'
import { relationId } from '@/platform/lib'
import { hasAgent } from '@/platform/payload/roles'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import { OAUTH_CLIENTS } from '../../domain/oauth/constants'
import { accountById } from '../../domain/oauth/queries'
import type { OAuthClient } from '../../domain/oauth/types'
import type { AgentAccounts, ClientRegistry } from '../../domain/ports'
import type { ReviewerClients } from '../../domain/publisherPorts'
import { scopesOf } from '../../domain/scopes'

/** A stored client as the sign-in reads it, or null when it has no public id or account. */
function toOAuthClient(doc: OAuthClientDoc): OAuthClient | null {
  if (!doc.clientId) return null
  const agentId = relationId(doc.agent)
  if (agentId === null) return null
  return {
    id: toItemId(doc.id),
    clientId: doc.clientId,
    name: doc.name,
    redirectUris: (doc.redirectUris ?? []).map((row) => row.uri),
    enabled: doc.enabled !== false,
    agentId: toItemId(agentId),
    scopes: scopesOf(doc.scopes),
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt) : null,
  }
}

/** The client an admin registered under this ID, or null. Reads past access: only the server asks. */
export async function findOAuthClient(
  payload: Payload,
  clientId: string,
): Promise<OAuthClient | null> {
  const { docs } = await payload.find({
    collection: OAUTH_CLIENTS,
    where: { clientId: { equals: clientId } },
    limit: 1,
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const doc = docs[0]
  return doc ? toOAuthClient(doc) : null
}

/** The registered clients on Payload (the `ClientRegistry` port, #1924). */
export const payloadClientRegistry = (payload: Payload): ClientRegistry => ({
  findClient: (clientId) => findOAuthClient(payload, clientId),
})

/**
 * Every client acting as an account, as stored now, read past access (the `ReviewerClients` port,
 * #1976): the publisher checks each one on every pass, so a client switched off, expired, moved or
 * stripped of `review` stops it. An id that is no stored id has none.
 */
export const payloadReviewerClients = (payload: Payload): ReviewerClients => ({
  async clientsActingAs(account) {
    const stored = toStoredId(account)
    if (stored === null) return []
    const { docs } = await payload.find({
      collection: OAUTH_CLIENTS,
      where: { agent: { equals: stored } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    return docs.flatMap((doc) => toOAuthClient(doc) ?? [])
  },
})

/**
 * The accounts a client acts as, on Payload (the `AgentAccounts` port): whether one still exists
 * and is an agent, so a changed role ends its tokens, and its display name for the approval page,
 * read alone (never the email address). An id that is no stored id is no agent and has no name.
 */
export const payloadAgentAccounts = (payload: Payload): AgentAccounts => ({
  async isAgent(id) {
    const stored = toStoredId(id)
    if (stored === null) return false
    const account = await payload.findByID(accountById(stored)).catch(() => null)
    return account !== null && hasAgent(account)
  },
  async displayName(id) {
    const stored = toStoredId(id)
    if (stored === null) return null
    const account = await payload
      .findByID({ ...accountById(stored), select: { name: true } })
      .catch(() => null)
    return account?.name ?? null
  },
})
