import { createHash } from 'node:crypto'

import type { ItemId } from '@/platform/lib'

import type { Credential, OAuthClient } from '../domain/oauth/types'
import type { OAuthStores } from '../domain/ports'

/*
 * The sign-in's stores in memory, for the model's tests (#1924). Held to the same contract as the
 * Payload stores (`oauthStoreContract.ts`), so a test on it says what the real stores do. It keeps
 * a hash of each secret, never the secret, and joins each credential to its client as the client
 * is now. Ids are text it gives in order; one it never gave names nothing.
 */

/** What the fake holds at the start: registered clients, the ids of the agent accounts, and names. */
export type OAuthStoresSeed = {
  clients?: OAuthClient[]
  agentIds?: ItemId[]
  /** Accounts' display names, by id */
  names?: Record<ItemId, string>
}

type Kept = Omit<Credential, 'client'> & { clientId: ItemId; secretHash: string }

const hashOf = (secret: string) => createHash('sha256').update(secret).digest('hex')

/** A registered client, on and unexpired unless `over` says otherwise. */
export const fakeClient = (over: Partial<OAuthClient> = {}): OAuthClient => ({
  id: '1',
  clientId: 'mcp_fake',
  name: 'Claude',
  redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
  enabled: true,
  agentId: '1',
  scopes: ['read', 'suggest'],
  expiresAt: null,
  ...over,
})

/** The three stores over one in-memory set of clients, credentials and agent accounts. */
export function inMemoryOAuthStores({
  clients = [],
  agentIds = [],
  names = {},
}: OAuthStoresSeed = {}): OAuthStores {
  const credentials = new Map<ItemId, Kept>()
  let lastId = 0

  const clientOf = (id: ItemId): Credential['client'] | null => {
    const client = clients.find((c) => c.id === id)
    if (!client) return null
    const { name: _name, redirectUris: _uris, ...held } = client
    return held
  }

  return {
    clients: {
      async findClient(clientId) {
        const found = clients.find((c) => c.clientId === clientId)
        return found ? { ...found } : null
      },
    },

    credentials: {
      async save({ secret, clientId, redirectUri, codeChallenge, ...given }) {
        const id = String(++lastId)
        credentials.set(id, {
          ...given,
          id,
          clientId,
          secretHash: hashOf(secret),
          scope: [...given.scope],
          usedAt: null,
          revokedAt: null,
          redirectUri: redirectUri ?? null,
          codeChallenge: codeChallenge ?? null,
        })
      },

      async findBySecret(secret) {
        const hash = hashOf(secret)
        const kept = [...credentials.values()].find((c) => c.secretHash === hash)
        const client = kept && clientOf(kept.clientId)
        if (!kept || !client) return null
        const { secretHash: _hash, clientId: _clientId, ...credential } = kept
        return { ...credential, scope: [...credential.scope], client }
      },

      // Nothing awaits between the look and the mark, so two calls can never both win
      async spend(id, at) {
        const kept = credentials.get(id)
        if (!kept || kept.usedAt) return false
        kept.usedAt = at
        return true
      },

      async endFamily(family, at) {
        for (const kept of credentials.values()) {
          if (kept.family === family && !kept.revokedAt) kept.revokedAt = at
        }
      },

      async isFamilyEnded(family) {
        return [...credentials.values()].some((c) => c.family === family && c.revokedAt)
      },
    },

    accounts: {
      async isAgent(id) {
        return agentIds.includes(id)
      },
      async displayName(id) {
        return Object.hasOwn(names, id) ? (names[id] ?? null) : null
      },
    },
  }
}
