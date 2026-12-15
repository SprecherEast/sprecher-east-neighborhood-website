import type {
  CollectionAfterChangeHook,
  CollectionSlug,
  Payload,
  PayloadRequest,
  SanitizedConfig,
} from 'payload'
import { vi } from 'vitest'

import type { User } from '@/payload-types'
import { p, root } from '@/platform/lib/lexicalNodes'

/**
 * Shared by the tests that send real requests to Payload booted on an in-memory SQLite database:
 * no file, no network, no email.
 */

/** Saving published content refreshes cached pages, which needs Next.js. */
export const NO_REVALIDATE = { disableRevalidate: true }

/**
 * Boots Payload with the real config on a fresh in-memory database, or on `databaseUri` (a
 * temporary file) for a test that needs transactions: libsql opens a new, empty in-memory database
 * for each connection, and a transaction takes the client's connection.
 */
export async function bootPayload(
  databaseUri = 'file::memory:',
): Promise<{ payload: Payload; config: SanitizedConfig }> {
  vi.stubEnv('DATABASE_URI', databaseUri)
  vi.stubEnv('PAYLOAD_SECRET', 'in-memory-test-secret-0123456789abcdef')
  vi.stubEnv('SMTP_HOST', '')
  const { getPayload } = await import('payload')
  const config = await (await import('@payload-config')).default
  return { payload: await getPayload({ config }), config }
}

export type Account = User & { collection: 'users' }

/** A local request as `account`, or as no one, for a test that calls an adapter with its request. */
export async function requestAs(payload: Payload, account?: Account): Promise<PayloadRequest> {
  const { createLocalReq } = await import('payload')
  return createLocalReq(account ? { user: account } : {}, payload)
}

/** The password `createAccount` gives the account called `name`, and `signIn` signs in with. */
export const testPassword = (name: string) => `${name}-password-for-tests`

/** An account with this role, its name also its email's local part and password prefix. */
export async function createAccount(
  payload: Payload,
  role: User['role'],
  name: string,
): Promise<Account> {
  const user = await payload.create({
    collection: 'users',
    data: { email: `${name}@example.com`, password: testPassword(name), name, role },
    disableVerificationEmail: true,
    overrideAccess: true,
  })
  // Verified, as opening the emailed link would, so the account can sign in. The first account on
  // an empty database becomes an admin whatever role it is given (#354), so the role is set again.
  await payload.db.updateOne({
    collection: 'users',
    id: user.id,
    data: { _verified: true, role },
  })
  return { ...user, role, collection: 'users' }
}

/** Signs an account `createAccount` made in, and gives its token for the `Authorization` header. */
export async function signIn(payload: Payload, account: Account): Promise<string> {
  const { token } = await payload.login({
    collection: 'users',
    data: { email: account.email, password: testPassword(account.name ?? '') },
  })
  return token ?? ''
}

/** A one-paragraph rich text, as the editor saves it. */
export const paragraph = (text: string) => root([p(text)])

/**
 * Makes the next save to `collection` fail after its row is written, as a hook Payload runs after
 * saving would; the database keeps no transactions, so the row stays. For the tests of what a
 * caller answers then. A failed page refresh no longer does this: it is logged and the save's
 * later steps still run (#1670). Returns a function that takes the failure away again.
 */
export function failAStepAfterSaving(payload: Payload, collection: CollectionSlug): () => void {
  const hooks = payload.collections[collection].config.hooks.afterChange
  let armed = true
  const failOnce: CollectionAfterChangeHook = ({ doc }) => {
    if (!armed) return doc
    armed = false
    throw new Error('A step after saving failed.')
  }
  hooks.push(failOnce)
  return () => {
    const at = hooks.indexOf(failOnce)
    if (at >= 0) hooks.splice(at, 1)
  }
}
