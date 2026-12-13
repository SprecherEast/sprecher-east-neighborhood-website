import { fakeClient, inMemoryOAuthStores } from './inMemoryOAuthStores'
import { describeOAuthStoreContract, SEEDED_CLIENT } from './oauthStoreContract'

/** The in-memory fake against the sign-in's storage contract. */
describeOAuthStoreContract('the in-memory fake', async () => {
  const expiredAt = new Date('2026-01-01T00:00:00.000Z')
  const agentId = '10'
  const client = (id: string, over: Parameters<typeof fakeClient>[0] = {}) =>
    fakeClient({ ...SEEDED_CLIENT, id, clientId: `mcp_${id}`, agentId, ...over })
  const clients = {
    on: client('1'),
    off: client('2', { enabled: false }),
    expired: client('3', { expiresAt: expiredAt }),
  }
  return {
    stores: inMemoryOAuthStores({
      clients: Object.values(clients),
      agentIds: [agentId],
      names: { [agentId]: 'scout' },
    }),
    agentId,
    personId: '11',
    clients,
    expiredAt,
  }
})
