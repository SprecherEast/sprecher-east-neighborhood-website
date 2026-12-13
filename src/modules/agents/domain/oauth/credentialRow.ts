import { relationId, type Relation } from '@/platform/lib'

import { scopeList, scopesOf } from '../scopes'
import type { TokenKind } from './constants'
import type { Credential } from './types'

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
 * The row as the rules read it, with Payload's own ids; null when its client was not loaded (so it
 * cannot be judged). The sign-in's store gives the core these ids as `ItemId`s (#1924); the MCP
 * credential check reads them as they are until it moves onto the ports (#1936).
 */
export function toCredential(row: CredentialRow): Credential<number> | null {
  if (typeof row.client !== 'object') return null
  return {
    id: row.id,
    kind: row.kind,
    family: row.family,
    client: {
      id: row.client.id,
      clientId: row.client.clientId ?? '',
      enabled: row.client.enabled !== false,
      // Unknown when the row did not carry it, which can never equal an agent: it reads as changed
      agentId: relationId(row.client.agent) ?? 0,
      scopes: scopesOf(row.client.scopes),
      expiresAt: date(row.client.expiresAt),
    },
    agentId: relationId(row.agent) ?? 0,
    consentedBy: relationId(row.consentedBy),
    resource: row.resource,
    scope: scopeList(row.scope),
    expiresAt: new Date(row.expiresAt),
    usedAt: date(row.usedAt),
    revokedAt: date(row.revokedAt),
    redirectUri: row.redirectUri ?? null,
    codeChallenge: row.codeChallenge ?? null,
  }
}
