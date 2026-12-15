import { may, type Viewer } from '@/platform/lib'

import type { RawParams } from '../../domain/oauth/authorizeRequest'
import { approvePath } from '../../domain/oauth/approveLink'
import type { ConsentRequest } from '../../domain/oauth/consent'
import type { ClientFacts, SiteAddresses } from '../../domain/oauth/types'
import type { AgentAccounts, ClientRegistry, ConsentTickets } from '../../domain/ports'
import { checkAuthorization, type Checked } from './checkAuthorization'

export type ConsentView = ClientFacts & {
  agentName: string | null
  request: ConsentRequest
  ticket: string
}

/** Only the two facts of a checked request leave for a page, never the account or the request */
const clientFacts = ({ clientName, redirectHost }: ClientFacts): ClientFacts => ({
  clientName,
  redirectHost,
})

type Refusal = Exclude<Checked, { kind: 'ok' }>

export type Continuing =
  | Refusal
  | ({
      kind: 'continue'
      /** The approval page, on this site, for exactly this request */
      next: string
    } & ClientFacts)

export type Beginning =
  | Refusal
  | { kind: 'sign-in-needed'; returnTo: string }
  | { kind: 'admin-needed' }
  | { kind: 'consent'; view: ConsentView }

/** What the approval page reads: the registered tools, the agent accounts, and the tickets. */
export type ApprovalStores = {
  clients: ClientRegistry
  accounts: AgentAccounts
  tickets: ConsentTickets
}

/**
 * The first page of a connection (#1501), reached from the AI tool's own site. This page reads no
 * session and shows nothing about any account: only who is asking, and a link that carries the
 * checked request to the next page, opened from this site. That approval ignores a session from
 * another site (`isFromAnotherSite`), so only there is the signed-in admin seen.
 */
export async function continueAuthorization(
  clients: ClientRegistry,
  site: SiteAddresses,
  params: RawParams,
  headers: Headers,
  now: Date,
): Promise<Continuing> {
  const checked = await checkAuthorization(clients, site, params, headers, now)
  if (checked.kind !== 'ok') return checked
  return {
    kind: 'continue',
    ...clientFacts(checked),
    next: approvePath(checked.request),
  }
}

/**
 * The approval page, opened from the first page on this site, so the session is read as for
 * any page (`viewer`, the account signed in on it, or `null`): a visitor is asked to sign in and
 * come back to this same request, only an admin is shown the approval, and the request is checked
 * again from scratch, never trusted for having passed the first page. The admin's ticket is issued
 * at `now`, for exactly the request shown.
 */
export async function beginAuthorization(
  { clients, accounts, tickets }: ApprovalStores,
  site: SiteAddresses,
  params: RawParams,
  headers: Headers,
  viewer: Viewer | null,
  now: Date,
): Promise<Beginning> {
  const checked = await checkAuthorization(clients, site, params, headers, now)
  if (checked.kind !== 'ok') return checked
  if (!viewer) return { kind: 'sign-in-needed', returnTo: approvePath(checked.request) }
  if (!may(viewer, 'administer')) return { kind: 'admin-needed' }
  return {
    kind: 'consent',
    view: {
      ...clientFacts(checked),
      agentName: await accounts.displayName(checked.agentId),
      request: checked.request,
      ticket: tickets.issue(checked.request, viewer.id, now),
    },
  }
}
