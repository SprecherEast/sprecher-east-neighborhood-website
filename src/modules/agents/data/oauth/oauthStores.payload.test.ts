import { vi } from 'vitest'

import { toItemId } from '@/platform/payload/storedId'
import { bootPayload, createAccount } from '@/platform/payload/testing/inMemoryPayload'

import { OAUTH_CLIENTS } from '../../domain/oauth/constants'
import { describeOAuthRevocationContract } from '../../testing/oauthRevocationContract'
import {
  describeOAuthStoreContract,
  type OAuthStoreFixture,
  SEEDED_CLIENT,
} from '../../testing/oauthStoreContract'

/**
 * The Payload stores of clients and credentials, as `data/adapter.ts` binds them, against the
 * sign-in's storage contract, on in-memory SQLite. Clients are registered as an admin registers them; their public ids come from
 * the collection's own hook.
 */

vi.mock('server-only', () => ({}))

/** The site booted once for the file, with the accounts and clients both suites read. */
let booted: Promise<OAuthStoreFixture> | undefined
const seeded = () => (booted ??= seed())

async function seed(): Promise<OAuthStoreFixture> {
  const { payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { agentsAdapter } = await import('../adapter')
  const agent = await createAccount(payload, 'agent', 'scout')
  const person = await createAccount(payload, 'guest', 'neighbor')
  const expiredAt = new Date('2026-01-01T00:00:00.000Z')

  const register = async (name: string, over: { enabled?: boolean; expiresAt?: string } = {}) => {
    const doc = await payload.create({
      collection: OAUTH_CLIENTS,
      data: {
        name: SEEDED_CLIENT.name,
        agent: agent.id,
        scopes: SEEDED_CLIENT.scopes,
        redirectUris: SEEDED_CLIENT.redirectUris.map((uri) => ({ uri })),
        enabled: over.enabled ?? true,
        expiresAt: over.expiresAt,
      },
      overrideAccess: true,
    })
    if (!doc.clientId) throw new Error(`The client ${name} was given no public id`)
    return { id: toItemId(doc.id), clientId: doc.clientId }
  }

  return {
    stores: agentsAdapter.oauthStores(payload),
    agentId: toItemId(agent.id),
    personId: toItemId(person.id),
    clients: {
      on: await register('on'),
      off: await register('off', { enabled: false }),
      expired: await register('expired', { expiresAt: expiredAt.toISOString() }),
    },
    expiredAt,
  }
}

describeOAuthStoreContract('the Payload stores', seeded)
describeOAuthRevocationContract('the Payload stores', seeded)
