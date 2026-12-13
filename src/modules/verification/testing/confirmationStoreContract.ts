import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib/itemId'

import type { ConfirmationStore } from '../domain/ports'

/*
 * The Email verification storage port's contract (decision 0026 §3.2, #1887): one suite, run
 * against every store of confirmations, so the in-memory fake behaves as the real store does. No
 * case names the store it runs on. Runners: `inMemoryConfirmationStore.test.ts` (the fake) and
 * `data/confirmationStore.payload.test.ts` (Payload).
 */

/** A confirmation to store, with the token of its link. */
export type SeedConfirmation = {
  email: string
  token: string
  confirmedAt?: string | null
  tokenExpiresAt?: string | null
}

/** A store under test: `seed` replaces everything it holds; `replaceLink` is a newer link for an address. */
export type ConfirmationStoreHarness = {
  seed(
    records: SeedConfirmation[],
  ): Promise<{ store: ConfirmationStore; ids: Record<string, ItemId> }>
  replaceLink(email: string, token: string): Promise<void>
}

const ANA = 'ana@example.com'
const BEN = 'ben@example.com'
const ANA_TOKEN = 'a'.repeat(43)
const BEN_TOKEN = 'b'.repeat(43)
const NEWER_TOKEN = 'c'.repeat(43)
const CONFIRMED_AT = '2026-12-01T10:00:00.000Z'
const EXPIRES_AT = '2026-12-02T10:00:00.000Z'

/** Runs the contract against the store `setup` gives. */
export function describeConfirmationStoreContract(
  name: string,
  setup: () => Promise<ConfirmationStoreHarness>,
) {
  describe(`the confirmation store: ${name}`, () => {
    let harness: ConfirmationStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    it('finds the record a link’s token belongs to, with where the link stands', async () => {
      const { store, ids } = await harness.seed([
        { email: ANA, token: ANA_TOKEN, confirmedAt: null, tokenExpiresAt: EXPIRES_AT },
        { email: BEN, token: BEN_TOKEN, confirmedAt: CONFIRMED_AT, tokenExpiresAt: null },
      ])
      expect(await store.findByLinkToken(ANA_TOKEN)).toEqual({
        id: ids[ANA],
        email: ANA,
        confirmedAt: null,
        tokenExpiresAt: EXPIRES_AT,
        sendCount: 0,
        sendWindowStart: null,
        welcomeSentAt: null,
      })
      expect(await store.findByLinkToken(BEN_TOKEN)).toMatchObject({
        id: ids[BEN],
        email: BEN,
        confirmedAt: CONFIRMED_AT,
        tokenExpiresAt: null,
      })
    })

    it('finds nothing for a token no record holds', async () => {
      const { store } = await harness.seed([{ email: ANA, token: ANA_TOKEN }])
      expect(await store.findByLinkToken(NEWER_TOKEN)).toBeNull()
      expect(await store.findByLinkToken('')).toBeNull()
    })

    it('finds nothing for the older token once a newer link was issued', async () => {
      const { store, ids } = await harness.seed([
        { email: ANA, token: ANA_TOKEN },
        { email: BEN, token: BEN_TOKEN },
      ])
      await harness.replaceLink(ANA, NEWER_TOKEN)
      expect(await store.findByLinkToken(ANA_TOKEN)).toBeNull()
      expect(await store.findByLinkToken(NEWER_TOKEN)).toMatchObject({ id: ids[ANA], email: ANA })
      expect(await store.findByLinkToken(BEN_TOKEN)).toMatchObject({ id: ids[BEN] })
    })
  })
}
