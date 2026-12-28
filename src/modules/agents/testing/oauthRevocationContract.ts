import { randomUUID } from 'node:crypto'

import { beforeAll, describe, expect, it } from 'vitest'

import type { NewCredential } from '../domain/oauth/types'
import type { OAuthStoreFixture } from './oauthStoreContract'

/*
 * The part of the sign-in's storage contract an admin's change in Admin rests on (#1936), run
 * against every store by `describeOAuthStoreContract`'s runners: ending a client's or a family's
 * credentials, and deleting a client's. They touch what they name and nothing else, and a credential
 * that ended keeps the moment it first did.
 */
export function describeOAuthRevocationContract(
  name: string,
  setup: () => Promise<OAuthStoreFixture>,
) {
  describe(`ending and deleting a client's credentials: ${name}`, () => {
    let f: OAuthStoreFixture

    beforeAll(async () => {
      f = await setup()
    }, 60_000)

    /** Saves a credential, by default of the `on` client, and gives its secret and family */
    const saved = async (over: Partial<NewCredential> = {}) => {
      const credential: NewCredential = {
        kind: 'refresh',
        secret: `ser_${randomUUID()}`,
        family: randomUUID(),
        clientId: f.clients.on.id,
        agentId: f.agentId,
        consentedBy: null,
        resource: 'https://sprechereast.com/api/mcp',
        scope: ['read'],
        expiresAt: new Date('2027-01-01T00:00:00.000Z'),
        ...over,
      }
      await f.stores.credentials.save(credential)
      return credential
    }
    const endedAt = async ({ secret }: NewCredential) =>
      (await f.stores.credentials.findBySecret(secret))?.revokedAt?.toISOString() ?? null

    const FIRST = '2026-12-13T12:00:00.000Z'
    const LATER = '2026-12-13T13:00:00.000Z'

    it('ends every credential of a client, of any family and kind, and no other client’s', async () => {
      const own = [await saved(), await saved({ kind: 'access' }), await saved({ kind: 'code' })]
      const other = await saved({ clientId: f.clients.off.id })
      await f.stores.credentials.revokeUnrevoked({ clientRecord: f.clients.on.id }, new Date(LATER))
      for (const credential of own) {
        expect(await endedAt(credential)).toBe(LATER)
        expect(await f.stores.credentials.isFamilyEnded(credential.family)).toBe(true)
      }
      expect(await endedAt(other)).toBeNull()
    })

    it('ends every credential of a family, and no other family', async () => {
      const first = await saved()
      const second = await saved({ family: first.family, kind: 'access' })
      const other = await saved()
      await f.stores.credentials.revokeUnrevoked({ family: first.family }, new Date(LATER))
      expect(await endedAt(first)).toBe(LATER)
      expect(await endedAt(second)).toBe(LATER)
      expect(await endedAt(other)).toBeNull()
    })

    it('keeps the moment a credential first ended', async () => {
      const early = await saved()
      await f.stores.credentials.revokeUnrevoked({ family: early.family }, new Date(FIRST))
      const late = await saved({ family: early.family })
      await f.stores.credentials.revokeUnrevoked({ family: early.family }, new Date(LATER))
      expect(await endedAt(early)).toBe(FIRST)
      expect(await endedAt(late)).toBe(LATER)
    })

    it('deletes every credential of a client, ended or not, and no other client’s', async () => {
      const own = [await saved(), await saved({ kind: 'access' })]
      await f.stores.credentials.endFamily(own[0]?.family ?? '', new Date(FIRST))
      const other = await saved({ clientId: f.clients.off.id })
      await f.stores.credentials.deleteAllOfClient(f.clients.on.id)
      for (const { secret } of own) {
        expect(await f.stores.credentials.findBySecret(secret)).toBeNull()
      }
      expect(await f.stores.credentials.findBySecret(other.secret)).not.toBeNull()
    })

    it('does nothing for a client or family it never stored', async () => {
      const kept = await saved()
      for (const clientRecord of ['999999', '0', 'abc', '']) {
        await f.stores.credentials.revokeUnrevoked({ clientRecord }, new Date(LATER))
        await f.stores.credentials.deleteAllOfClient(clientRecord)
      }
      await f.stores.credentials.revokeUnrevoked({ family: randomUUID() }, new Date(LATER))
      expect(await f.stores.credentials.findBySecret(kept.secret)).not.toBeNull()
      expect(await endedAt(kept)).toBeNull()
    })
  })
}
