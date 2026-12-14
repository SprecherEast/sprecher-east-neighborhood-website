import { may, type Viewer } from '@/platform/lib'

import { readAuthorizeRequest, toAuthorizeParams } from '../../domain/oauth/authorizeRequest'
import type { ConsentRequest } from '../../domain/oauth/consent'
import {
  CONNECTION_REFUSED,
  OAUTH_ERROR_NAMES,
  REFUSED_DESCRIPTION,
} from '../../domain/oauth/constants'
import { redirectBack, redirectError } from '../../domain/oauth/redirects'
import { clientAccepts } from '../../domain/oauth/redirectUri'
import type { Grantee, SiteAddresses } from '../../domain/oauth/types'
import type { AuthorizationServer, ClientRegistry, ConsentTickets } from '../../domain/ports'
import { recordAllows, scopeList } from '../../domain/scopes'

export type Decision = 'approve' | 'deny'
export type Decided = { kind: 'redirect'; url: string } | { kind: 'refused'; message: string }

const REFUSED: Decided = { kind: 'refused', message: CONNECTION_REFUSED }

/** What the approval reads and asks: the registered clients, the tickets and the protocol engine. */
export type ApprovalPorts = {
  clients: ClientRegistry
  tickets: ConsentTickets
  authorizationServer: AuthorizationServer
}

/**
 * The approve or deny button (#1501). Everything the page showed is checked again, because a
 * button press is a request anyone could forge: the viewer must be a signed-in admin right now,
 * the ticket must be this admin's, unexpired at `now` and for exactly this request, and the client
 * and its redirect address must still be registered. Only then is the authorization server asked
 * for a code, bound to the PKCE challenge, the redirect address and the MCP address. It takes its
 * ports first, this site's addresses and the time, and reads no storage, clock or secret of its own
 * (#1925, #1926).
 */
export async function decideConsent(
  { clients, tickets, authorizationServer }: ApprovalPorts,
  site: SiteAddresses,
  request: ConsentRequest,
  ticket: string,
  decision: Decision,
  viewer: Viewer | null,
  now: Date,
): Promise<Decided> {
  if (!viewer || !may(viewer, 'administer')) return REFUSED
  const { origin, resource } = site
  if (!tickets.accepts(ticket, request, viewer.id, now)) return REFUSED
  const client = await clients.findClient(request.clientId)
  if (!clientAccepts(client, request.redirectUri, now)) {
    return REFUSED
  }
  // The same rules as the page, so a ticket for a request that no longer passes them is refused
  if (!readAuthorizeRequest(toAuthorizeParams(request), resource).ok) return REFUSED
  // The record may have been narrowed since the page was shown: no cached grants
  if (!recordAllows(scopeList(request.scope), client.scopes)) return REFUSED
  if (decision === 'deny') {
    const error = {
      code: 'access_denied',
      description: 'An admin did not approve the connection.',
    } as const
    return {
      kind: 'redirect',
      url: redirectError(request.redirectUri, origin, error, request.state),
    }
  }

  const grantee: Grantee = { agentId: client.agentId, consentedBy: viewer.id, resource }
  const issued = await authorizationServer.issueCode(request, grantee)
  if (issued.ok) {
    return {
      kind: 'redirect',
      url: redirectBack(request.redirectUri, origin, { code: issued.code, state: request.state }),
    }
  }
  // Never the server's own message: it can name internals. The client hears a plain code
  const code = OAUTH_ERROR_NAMES.has(issued.error) ? issued.error : 'server_error'
  const description =
    code === 'server_error' ? 'The server could not finish the sign-in.' : REFUSED_DESCRIPTION
  return {
    kind: 'redirect',
    url: redirectError(request.redirectUri, origin, { code, description }, request.state),
  }
}
