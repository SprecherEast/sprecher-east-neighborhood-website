import { createHash } from 'node:crypto'

import type { ItemId } from '@/platform/lib'

import type { Credential, OAuthClient } from '../domain/oauth/types'
import { agentAccountsOf } from '../domain/agentAccounts'
import type { AuthorizationStores } from '../domain/ports'

/*
 * The sign-in's stores in memory, for the tests of the OAuth library's model (#1924) and of the
 * check on every MCP call (#1936). Held to the same contract as the
 * Payload stores (`oauthStoreContract.ts`), so a test on it says what the real stores do. It keeps
 * a hash of each secret, never the secret, and joins each credential to its client as the client
 * is now. The accounts are a fake of the reader Accounts supplies, whose real one Accounts holds to a
 * contract of its own (#1928, #1929). Ids are text it gives in order; one it never gave names nothing.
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

/** The two stores over one in-memory set of clients and credentials, and the agent accounts. */
export function inMemoryOAuthStores({
  clients = [],
  agentIds = [],
  names = {},
}: OAuthStoresSeed = {}): AuthorizationStores {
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

      async revokeUnrevoked(which, at) {
        for (const kept of credentials.values()) {
          const named =
            'family' in which ? kept.family === which.family : kept.clientId === which.clientRecord
          if (named && !kept.revokedAt) kept.revokedAt = at
        }
      },

      async deleteAllOfClient(clientRecord) {
        for (const [id, kept] of credentials) {
          if (kept.clientId === clientRecord) credentials.delete(id)
        }
      },
    },

    accounts: agentAccountsOf({
      async find(id) {
        const isAgent = agentIds.includes(id)
        const name = Object.hasOwn(names, id) ? (names[id] ?? null) : null
        return isAgent || name !== null ? { name, isAgent } : null
      },
    }),
  }
}
