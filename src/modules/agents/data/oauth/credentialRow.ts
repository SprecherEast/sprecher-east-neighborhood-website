import { relationId, type Relation } from '@/platform/lib'
import { toItemId } from '@/platform/payload/storedId'

import type { TokenKind } from '../../domain/oauth/constants'
import type { Credential } from '../../domain/oauth/types'
import { scopeList, scopesOf } from '../../domain/scopes'

/** A row of the OAuth tokens collection, as Payload returns it with its client populated. */
export type CredentialRow = {
  id: number
  kind: TokenKind
  family: string
  client:
    | number
    | {
        id: number
        clientId?: string | null
        enabled?: boolean | null
        agent?: Relation | null
        scopes?: string[] | null
        expiresAt?: string | null
      }
  agent: Relation
  consentedBy?: Relation | null
  resource: string
  scope?: string | null
  expiresAt: string
  usedAt?: string | null
  revokedAt?: string | null
  redirectUri?: string | null
  codeChallenge?: string | null
}

const date = (value: string | null | undefined) => (value ? new Date(value) : null)

/**
 * The row as the rules read it, with Payload's ids as the core's opaque ones; null when its client
 * was not loaded (so it cannot be judged).
 */
export function toCredential(row: CredentialRow): Credential | null {
  if (typeof row.client !== 'object') return null
  const consentedBy = relationId(row.consentedBy)
  return {
    id: toItemId(row.id),
    kind: row.kind,
    family: row.family,
    client: {
      id: toItemId(row.client.id),
      clientId: row.client.clientId ?? '',
      enabled: row.client.enabled !== false,
      // Unknown when the row did not carry it, which can never equal an agent: it reads as changed
      agentId: toItemId(relationId(row.client.agent) ?? 0),
      scopes: scopesOf(row.client.scopes),
      expiresAt: date(row.client.expiresAt),
    },
    agentId: toItemId(relationId(row.agent) ?? 0),
    consentedBy: consentedBy === null ? null : toItemId(consentedBy),
    resource: row.resource,
    scope: scopeList(row.scope),
    expiresAt: new Date(row.expiresAt),
    usedAt: date(row.usedAt),
    revokedAt: date(row.revokedAt),
    redirectUri: row.redirectUri ?? null,
    codeChallenge: row.codeChallenge ?? null,
  }
}
