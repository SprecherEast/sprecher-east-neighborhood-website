import { randomUUID } from 'node:crypto'

import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { NewCredential } from '../domain/oauth/types'
import type { OAuthStores } from '../domain/ports'
import type { Scope } from '../domain/scopes'

/*
 * The sign-in's storage contract (decision 0026 §3.2, #1924): one suite, run against every store
 * of OAuth clients, credentials and agent accounts, so the in-memory fake the model's tests rely on
 * behaves as the real store does on what the security rules rest on: a credential found only by its
 * own secret, which never comes back; a spend that exactly one of two requests wins; a family that,
 * once ended, stays ended for what was saved before and after; and a client handed back as stored
 * for the rules to judge. No case names the store it runs on. Runners:
 * `testing/inMemoryOAuthStores.test.ts` (the fake) and `data/oauth/oauthStores.payload.test.ts`
 * (Payload, on an in-memory database).
 */

/** What every seeded client holds, so a case can tell it came back as stored. */
export const SEEDED_CLIENT = {
  name: 'Claude',
  redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
  scopes: ['read', 'suggest'] as Scope[],
}

/** The audience every credential here is issued for */
const RESOURCE = 'https://sprechereast.com/api/mcp'

/** A store under test, seeded once, and the ids it gave what it holds. */
export type OAuthStoreFixture = {
  stores: OAuthStores
  /** An agent account, which each client acts as */
  agentId: ItemId
  /** An account that is not an agent */
  personId: ItemId
  /** Three clients, each `SEEDED_CLIENT`: on, switched off, and expired at `expiredAt` */
  clients: Record<'on' | 'off' | 'expired', { id: ItemId; clientId: string }>
  expiredAt: Date
}

/** Runs the contract against the store `setup` gives. */
export function describeOAuthStoreContract(name: string, setup: () => Promise<OAuthStoreFixture>) {
  describe(`the sign-in's stores: ${name}`, () => {
    let f: OAuthStoreFixture

    beforeAll(async () => {
      f = await setup()
    }, 60_000)

    /** A credential of the `on` client, in a family and with a secret no other case uses */
    const fresh = (over: Partial<NewCredential> = {}): NewCredential => ({
      kind: 'refresh',
      secret: `ser_${randomUUID()}`,
      family: randomUUID(),
      clientId: f.clients.on.id,
      agentId: f.agentId,
      consentedBy: f.personId,
      resource: RESOURCE,
      scope: ['read'],
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      ...over,
    })

    /** Saves a credential and gives it back as the store found it */
    const saved = async (over: Partial<NewCredential> = {}) => {
      const credential = fresh(over)
      await f.stores.credentials.save(credential)
      const found = await f.stores.credentials.findBySecret(credential.secret)
      if (!found) throw new Error('The saved credential was not found')
      return { credential, found }
    }

    describe('clients', () => {
      it('finds a client by its public id, as stored', async () => {
        expect(await f.stores.clients.findClient(f.clients.on.clientId)).toEqual({
          ...SEEDED_CLIENT,
          id: f.clients.on.id,
          clientId: f.clients.on.clientId,
          enabled: true,
          agentId: f.agentId,
          expiresAt: null,
        })
      })

      it('hands back a client that is switched off or expired as stored, for the rules to judge', async () => {
        expect(await f.stores.clients.findClient(f.clients.off.clientId)).toMatchObject({
          id: f.clients.off.id,
          enabled: false,
        })
        const expired = await f.stores.clients.findClient(f.clients.expired.clientId)
        expect(expired).toMatchObject({ id: f.clients.expired.id, enabled: true })
        expect(expired?.expiresAt?.toISOString()).toBe(f.expiredAt.toISOString())
      })

      it('finds nothing under a public id no client has', async () => {
        expect(await f.stores.clients.findClient('mcp_nobody')).toBeNull()
        expect(await f.stores.clients.findClient('')).toBeNull()
      })
    })

    describe('agent accounts', () => {
      it('says an agent account is one, and any other account is not', async () => {
        expect(await f.stores.accounts.isAgent(f.agentId)).toBe(true)
        expect(await f.stores.accounts.isAgent(f.personId)).toBe(false)
      })

      it('says an id it never gave is no agent', async () => {
        for (const id of ['999999', '0', '-1', 'abc', '']) {
          expect(await f.stores.accounts.isAgent(id)).toBe(false)
        }
      })

      it("gives an account's display name, never its email address", async () => {
        const name = await f.stores.accounts.displayName(f.agentId)
        expect(name).toEqual(expect.any(String))
        expect(name).not.toContain('@')
      })

      it('gives no name for an id it never gave', async () => {
        for (const id of ['999999', '0', '-1', 'abc', '']) {
          expect(await f.stores.accounts.displayName(id)).toBeNull()
        }
      })
    })

    describe('saving and finding a credential', () => {
      it('finds it by its secret, with what the approval gave it and its client as it is now', async () => {
        const { credential, found } = await saved({
          kind: 'code',
          scope: ['read', 'suggest'],
          redirectUri: 'https://claude.ai/api/mcp/auth_callback',
          codeChallenge: 'challenge-1',
        })
        expect(found).toEqual({
          id: found.id,
          kind: 'code',
          family: credential.family,
          client: {
            id: f.clients.on.id,
            clientId: f.clients.on.clientId,
            enabled: true,
            agentId: f.agentId,
            scopes: SEEDED_CLIENT.scopes,
            expiresAt: null,
          },
          agentId: f.agentId,
          consentedBy: f.personId,
          resource: RESOURCE,
          scope: ['read', 'suggest'],
          expiresAt: credential.expiresAt,
          usedAt: null,
          revokedAt: null,
          redirectUri: 'https://claude.ai/api/mcp/auth_callback',
          codeChallenge: 'challenge-1',
        })
      })

      it('keeps a credential no one consented to, and one with no scope, as they were given', async () => {
        const { found } = await saved({ kind: 'access', consentedBy: null, scope: [] })
        expect(found).toMatchObject({ consentedBy: null, scope: [], redirectUri: null })
      })

      it('finds it by its own secret and by no other', async () => {
        const { credential } = await saved()
        const { credentials } = f.stores
        expect(await credentials.findBySecret(`${credential.secret}x`)).toBeNull()
        expect(await credentials.findBySecret(credential.secret.slice(0, -1))).toBeNull()
        expect(await credentials.findBySecret(credential.secret.toUpperCase())).toBeNull()
        expect(await credentials.findBySecret('')).toBeNull()
      })

      it('never hands the secret back', async () => {
        const { credential, found } = await saved()
        expect(JSON.stringify(found)).not.toContain(credential.secret)
      })

      it('gives each credential its own id', async () => {
        const first = await saved()
        const second = await saved({ family: first.credential.family })
        expect(second.found.id).not.toBe(first.found.id)
      })
    })

    describe('spending a code or refresh token', () => {
      it('spends it once, at the time given', async () => {
        const { credential, found } = await saved()
        const at = new Date('2026-12-13T10:00:00.000Z')
        expect(await f.stores.credentials.spend(found.id, at)).toBe(true)
        expect(await f.stores.credentials.spend(found.id, new Date())).toBe(false)
        const spent = await f.stores.credentials.findBySecret(credential.secret)
        expect(spent?.usedAt?.toISOString()).toBe(at.toISOString())
      })

      it('lets exactly one of two requests at once spend it', async () => {
        for (let round = 0; round < 5; round++) {
          const { found } = await saved()
          const at = new Date()
          const won = await Promise.all([
            f.stores.credentials.spend(found.id, at),
            f.stores.credentials.spend(found.id, at),
          ])
          expect(won.filter(Boolean)).toHaveLength(1)
        }
      })

      it('spends nothing under an id it never gave', async () => {
        for (const id of ['999999', '0', 'abc', '']) {
          expect(await f.stores.credentials.spend(id, new Date())).toBe(false)
        }
      })
    })

    describe('ending a family', () => {
      it('ends every credential of the family saved before it, and no other family', async () => {
        const first = await saved({ kind: 'access' })
        const second = await saved({ family: first.credential.family })
        const other = await saved()
        const at = new Date('2026-12-13T11:00:00.000Z')
        expect(await f.stores.credentials.isFamilyEnded(first.credential.family)).toBe(false)

        await f.stores.credentials.endFamily(first.credential.family, at)

        expect(await f.stores.credentials.isFamilyEnded(first.credential.family)).toBe(true)
        for (const { credential } of [first, second]) {
          const ended = await f.stores.credentials.findBySecret(credential.secret)
          expect(ended?.revokedAt?.toISOString()).toBe(at.toISOString())
        }
        expect(await f.stores.credentials.isFamilyEnded(other.credential.family)).toBe(false)
        const untouched = await f.stores.credentials.findBySecret(other.credential.secret)
        expect(untouched?.revokedAt).toBeNull()
      })

      it('keeps the family ended for a credential saved after it', async () => {
        const first = await saved()
        await f.stores.credentials.endFamily(first.credential.family, new Date())
        await saved({ family: first.credential.family, kind: 'access' })
        expect(await f.stores.credentials.isFamilyEnded(first.credential.family)).toBe(true)
      })

      it('keeps the moment a credential first ended when its family ends again', async () => {
        const { credential } = await saved()
        const firstEnd = new Date('2026-12-13T12:00:00.000Z')
        await f.stores.credentials.endFamily(credential.family, firstEnd)
        await f.stores.credentials.endFamily(
          credential.family,
          new Date('2026-12-13T13:00:00.000Z'),
        )
        const ended = await f.stores.credentials.findBySecret(credential.secret)
        expect(ended?.revokedAt?.toISOString()).toBe(firstEnd.toISOString())
      })

      it('reports no family it never stored as ended', async () => {
        expect(await f.stores.credentials.isFamilyEnded(randomUUID())).toBe(false)
      })
    })
  })
}
