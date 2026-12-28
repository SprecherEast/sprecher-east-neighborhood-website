import { and, eq, isNull } from '@payloadcms/db-sqlite/drizzle'
import type { Payload } from 'payload'

import type { ItemId } from '@/platform/lib'
import { sqliteTable } from '@/platform/payload/sqliteTable'
import { toStoredId } from '@/platform/payload/storedId'

import { OAUTH_CLIENTS, OAUTH_TOKENS } from '../../domain/oauth/constants'
import type { CredentialStore } from '../../domain/ports'
import { toCredential } from './credentialRow'
import { payloadRevocations } from './revocations'
import { hashToken } from './secrets'

/** The stored credential for an HMAC hash, with the client fields its rules read (#1499 adds scopes and expiry). */
const credentialByHash = (tokenHash: string) =>
  ({
    collection: OAUTH_TOKENS,
    where: { tokenHash: { equals: tokenHash } },
    limit: 1,
    depth: 1,
    pagination: false,
    populate: {
      [OAUTH_CLIENTS]: {
        clientId: true,
        enabled: true,
        agent: true,
        scopes: true,
        expiresAt: true,
      },
    },
    overrideAccess: true,
  }) as const

/** Rows of a family that have been revoked: one is enough to end the whole family. */
const revokedInFamily = (family: string) =>
  ({
    collection: OAUTH_TOKENS,
    where: { family: { equals: family }, revokedAt: { exists: true } },
    limit: 1,
    depth: 0,
    pagination: false,
    overrideAccess: true,
  }) as const

/** A stored id the store must have: one it never gave is the caller's mistake, never stored. */
function storedIdOf(id: ItemId, what: string): number {
  const stored = toStoredId(id)
  if (stored === null) throw new Error(`The OAuth credential names no stored ${what}`)
  return stored
}

/** The tokens table, for the two statements Payload's own API cannot make atomic. */
const tokensTable = (payload: Payload) => sqliteTable(payload, 'oauth_tokens')

/**
 * Codes and tokens on Payload (the `CredentialStore` port, #1924), in the OAuth tokens collection.
 * A secret is kept only as its HMAC with the site's secret (`hashToken`), and is looked up the
 * same way, so the core never hashes and nothing hands a secret back.
 */
export function payloadCredentialStore(payload: Payload): CredentialStore {
  return {
    async save(c) {
      await payload.create({
        collection: OAUTH_TOKENS,
        data: {
          kind: c.kind,
          tokenHash: hashToken(c.secret, payload.secret),
          family: c.family,
          client: storedIdOf(c.clientId, 'client'),
          agent: storedIdOf(c.agentId, 'account'),
          consentedBy: c.consentedBy === null ? null : storedIdOf(c.consentedBy, 'account'),
          resource: c.resource,
          scope: c.scope.join(' '),
          expiresAt: c.expiresAt.toISOString(),
          redirectUri: c.redirectUri,
          codeChallenge: c.codeChallenge,
        },
        depth: 0,
        overrideAccess: true,
      })
    },

    // Also the client's state now
    async findBySecret(secret) {
      const { docs } = await payload.find(credentialByHash(hashToken(secret, payload.secret)))
      return docs[0] ? toCredential(docs[0]) : null
    },

    /**
     * One UPDATE that only matches an unspent row, so two requests presenting the same credential
     * at the same moment cannot both win (a read and a write-back could let both through).
     */
    async spend(id, at) {
      const stored = toStoredId(id)
      if (stored === null) return false
      const { db, table } = tokensTable(payload)
      const spent = await db
        .update(table)
        .set({ usedAt: at.toISOString() })
        .where(and(eq(table.id, stored), isNull(table.usedAt)))
        .returning({ id: table.id })
      return spent.length === 1
    },

    /**
     * One UPDATE, so it is a single step the database cannot interleave with another request's
     * insert: every row saved before it is revoked by it, and a row saved after it finds the
     * revoked ones (the model's `saveToken` looks, before and after saving). Payload's own `update`
     * finds the rows and then changes them one by one, which would leave a window for a row saved
     * in between.
     */
    async endFamily(family, at) {
      const { db, table } = tokensTable(payload)
      await db
        .update(table)
        .set({ revokedAt: at.toISOString() })
        .where(and(eq(table.family, family), isNull(table.revokedAt)))
    },

    // One revoked row is enough to end the whole family
    async isFamilyEnded(family) {
      const { docs } = await payload.find(revokedInFamily(family))
      return docs.length > 0
    },

    ...payloadRevocations(payload),
  }
}
