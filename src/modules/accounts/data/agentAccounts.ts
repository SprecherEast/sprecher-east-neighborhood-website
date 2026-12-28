import type { Payload, PayloadRequest } from 'payload'

import type { User } from '@/payload-types'
import { ROLES } from '@/platform/lib'
import { failureKind } from '@/platform/payload/failureKind'
import { hasAgent } from '@/platform/payload/roles'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { AccountReference, AgentAccounts } from '../domain/accountReference'
import type { AccountId } from '../domain/ids'
import { payloadFor } from './sitePayload'

/*
 * What Accounts supplies of agent accounts (#1928). Both reads pass access control on purpose, as
 * accounts are private and only the server asks, and both fail closed: an id that is no stored id
 * is never looked up, and an account that is gone or can't be read is answered as null, so nobody
 * is taken for an agent.
 */

/** An account as Payload stores it, for its own side only. */
export type StoredUser = User

/**
 * Logs a failed read by the account's id and the kind of failure, and answers it as no account.
 * Never the error itself: every MCP call reads an account (#1936), and an error can hold more of it.
 */
const noAccountAfter = (payload: Payload, id: number) => (error: unknown) => {
  payload.logger.error(`Could not read account ${id} (${failureKind(error)})`)
  return null
}

/**
 * The reference for one account: its id, its name and whether it is an agent's, inside `req` when
 * a CMS request asks (its transaction). It selects the name and the role alone and passes on a
 * fresh object, so no other field of an account, its email address least of all, can come back.
 */
async function findAgentAccount(
  id: AccountId,
  req?: PayloadRequest,
): Promise<AccountReference | null> {
  const stored = toStoredId(id)
  if (stored === null) return null
  const payload = await payloadFor(req)
  const account = await payload
    .findByID({
      collection: 'users',
      id: stored,
      depth: 0,
      select: { name: true, role: true },
      overrideAccess: true,
      // A missing account returns null instead of throwing inside the caller's request
      disableErrors: true,
      req,
    })
    .catch(noAccountAfter(payload, stored))
  return (
    account && {
      id: toItemId(account.id),
      name: account.name ?? null,
      isAgent: account.role === ROLES.agent,
    }
  )
}

/**
 * The accounts AI agents act as, read inside a CMS request's `req`, or on the site's Payload for
 * the pages, which pass none.
 */
export const agentAccountsFor = (req?: PayloadRequest): AgentAccounts => ({
  find: (id) => findAgentAccount(id, req),
})

/**
 * The stored account an agent's credential acts as, or null when it is gone or its role is no
 * longer agent. For Payload's own side only: the MCP plugin needs the stored user to apply
 * collection access, so this never crosses into a core, which asks `agentAccountsFor` instead.
 */
export async function findAgentUser(payload: Payload, id: AccountId): Promise<StoredUser | null> {
  const stored = toStoredId(id)
  if (stored === null) return null
  const account = await payload
    .findByID({
      collection: 'users',
      id: stored,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
    })
    .catch(noAccountAfter(payload, stored))
  return account && hasAgent(account) ? account : null
}
