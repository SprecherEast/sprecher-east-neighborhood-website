import type { ItemId } from '@/platform/lib'

import {
  readAuthorizeRequest,
  readClientAndRedirect,
  type RawParams,
} from '../../domain/oauth/authorizeRequest'
import { CONNECTION_REFUSED } from '../../domain/oauth/constants'
import type { ConsentRequest } from '../../domain/oauth/consent'
import { redirectError } from '../../domain/oauth/redirects'
import type { ClientFacts, SiteAddresses } from '../../domain/oauth/types'
import { clientAccepts } from '../../domain/oauth/redirectUri'
import { grantFor, scopeList } from '../../domain/scopes'
import type { ClientRegistry } from '../../domain/ports'
import { createConnectionLimit } from './connectionLimit'

// In memory, as the MCP and token limits are: the site runs as one process
const allows = createConnectionLimit()

export type Checked =
  /** The request cannot be trusted enough to send anything back: say so on the site */
  | { kind: 'refused'; message: string }
  /** The request is understood but wrong: tell the client */
  | { kind: 'redirect'; url: string }
  | { kind: 'too-many' }
  | ({
      kind: 'ok'
      request: ConsentRequest
      agentId: ItemId
    } & ClientFacts)

/**
 * What both pages of the connection do first (#1501), in this order, so nothing is sent anywhere
 * or asked of anyone before it is safe: a limit per connection (each visit reads the store);
 * the client must be registered, on and unexpired at `now`, the redirect address one of its own,
 * and the request complete (PKCE S256, state, the MCP address `site.resource` as resource, scopes
 * we know). The request leaves with only the scopes the client's record allows (#1499), so both
 * pages show and carry the same grant; none at all is `invalid_scope`. An error sent back to the
 * tool names this site (`site.origin`) as its issuer. Reads no session, and no clock (#1925).
 */
export async function checkAuthorization(
  clients: ClientRegistry,
  site: SiteAddresses,
  params: RawParams,
  headers: Headers,
  now: Date,
): Promise<Checked> {
  if (!allows(headers, now.getTime())) return { kind: 'too-many' }
  const ids = readClientAndRedirect(params)
  if (!ids.ok) return { kind: 'refused', message: ids.message }
  const client = await clients.findClient(ids.clientId)
  if (!clientAccepts(client, ids.redirectUri, now)) {
    return { kind: 'refused', message: CONNECTION_REFUSED }
  }
  const read = readAuthorizeRequest(params, site.resource)
  if (!read.ok) {
    const state = typeof params.state === 'string' ? params.state : undefined
    return { kind: 'redirect', url: redirectError(ids.redirectUri, site.origin, read.error, state) }
  }
  // Never more than the client's record allows, whatever it asked for
  const granted = grantFor(scopeList(read.request.scope), client.scopes)
  if (granted.length === 0) {
    const error = {
      code: 'invalid_scope',
      description: 'This AI agent is not allowed what it asked for.',
    } as const
    return {
      kind: 'redirect',
      url: redirectError(ids.redirectUri, site.origin, error, read.request.state),
    }
  }
  return {
    kind: 'ok',
    request: { ...read.request, scope: granted.join(' ') },
    clientName: client.name,
    agentId: client.agentId,
    redirectHost: new URL(ids.redirectUri).host,
  }
}
