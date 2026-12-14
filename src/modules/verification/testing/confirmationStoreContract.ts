import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib/itemId'

import type { ConfirmationStore, NewLink } from '../domain/ports'
import { parseConfirmationToken } from '../domain/tokenFormat'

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

/** A store under test: `seed` replaces everything it holds. */
export type ConfirmationStoreHarness = {
  seed(
    records: SeedConfirmation[],
  ): Promise<{ store: ConfirmationStore; ids: Record<string, ItemId> }>
}

const ANA = 'ana@example.com'
const BEN = 'ben@example.com'
const CY = 'cy@example.com'
const ANA_TOKEN = 'a'.repeat(43)
const BEN_TOKEN = 'b'.repeat(43)
const NEWER_TOKEN = 'c'.repeat(43)
const CONFIRMED_AT = '2026-12-01T10:00:00.000Z'
const EXPIRES_AT = '2026-12-02T10:00:00.000Z'
const CLICKED_AT = '2026-12-01T12:00:00.000Z'
const LATER = '2026-12-01T13:00:00.000Z'
/** A first link for an address: the window starts with it. */
const FIRST_LINK: NewLink = {
  sendCount: 1,
  sendWindowStart: CLICKED_AT,
  expiresAt: EXPIRES_AT,
  sentAt: CLICKED_AT,
}
/** A later link in the same window. */
const NEXT_LINK: NewLink = {
  sendCount: 2,
  sendWindowStart: CLICKED_AT,
  expiresAt: '2026-12-02T13:00:00.000Z',
  sentAt: LATER,
}

/** A token a store handed out: the shape of the site's links (`parseConfirmationToken`). */
function expectLinkToken(token: string) {
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  expect(parseConfirmationToken(token)).toBe(token)
}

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

    it('finds an address’s record, and nothing for an address it doesn’t hold', async () => {
      const { store, ids } = await harness.seed([
        { email: ANA, token: ANA_TOKEN, confirmedAt: null, tokenExpiresAt: EXPIRES_AT },
        { email: BEN, token: BEN_TOKEN, confirmedAt: CONFIRMED_AT, tokenExpiresAt: null },
      ])
      expect(await store.findByAddress(ANA)).toEqual({
        id: ids[ANA],
        email: ANA,
        confirmedAt: null,
        tokenExpiresAt: EXPIRES_AT,
        sendCount: 0,
        sendWindowStart: null,
        welcomeSentAt: null,
      })
      expect(await store.findByAddress(BEN)).toMatchObject({
        id: ids[BEN],
        confirmedAt: CONFIRMED_AT,
      })
      expect(await store.findByAddress(CY)).toBeNull()
    })

    it('starts a record with its first link: the token finds it, with the window as written', async () => {
      const { store } = await harness.seed([{ email: ANA, token: ANA_TOKEN }])

      const token = await store.startWithLink(CY, FIRST_LINK)

      expectLinkToken(token)
      const record = {
        email: CY,
        confirmedAt: null,
        tokenExpiresAt: FIRST_LINK.expiresAt,
        sendCount: FIRST_LINK.sendCount,
        sendWindowStart: FIRST_LINK.sendWindowStart,
        welcomeSentAt: null,
      }
      expect(await store.findByLinkToken(token)).toMatchObject(record)
      expect(await store.findByAddress(CY)).toEqual({
        ...record,
        id: (await store.findByLinkToken(token))?.id,
      })
      // The other record is untouched
      expect(await store.findByLinkToken(ANA_TOKEN)).toMatchObject({ email: ANA })
    })

    it('refuses to start a second record for an address that has one, and keeps the first', async () => {
      const { store, ids } = await harness.seed([{ email: ANA, token: ANA_TOKEN }])

      await expect(store.startWithLink(ANA, FIRST_LINK)).rejects.toThrow()

      expect(await store.findByLinkToken(ANA_TOKEN)).toMatchObject({ id: ids[ANA], sendCount: 0 })
    })

    it('of two starts at once for one new address, one rejects', async () => {
      const { store } = await harness.seed([])
      const starts = await Promise.allSettled([
        store.startWithLink(CY, FIRST_LINK),
        store.startWithLink(CY, FIRST_LINK),
      ])
      expect(starts.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
    })

    it('replaces a record’s link: only the new token finds it, with the window as written', async () => {
      const { store, ids } = await harness.seed([
        { email: ANA, token: ANA_TOKEN, tokenExpiresAt: EXPIRES_AT },
        { email: BEN, token: BEN_TOKEN },
      ])

      const newer = await store.replaceLink(ids[ANA] ?? '', NEXT_LINK)

      expectLinkToken(newer)
      expect(newer).not.toBe(ANA_TOKEN)
      expect(await store.findByLinkToken(ANA_TOKEN)).toBeNull()
      expect(await store.findByLinkToken(newer)).toEqual({
        id: ids[ANA],
        email: ANA,
        confirmedAt: null,
        tokenExpiresAt: NEXT_LINK.expiresAt,
        sendCount: NEXT_LINK.sendCount,
        sendWindowStart: NEXT_LINK.sendWindowStart,
        welcomeSentAt: null,
      })
      // The other record is untouched
      expect(await store.findByLinkToken(BEN_TOKEN)).toMatchObject({ id: ids[BEN], sendCount: 0 })
    })

    it('hands out a different token for every link', async () => {
      const { store, ids } = await harness.seed([{ email: ANA, token: ANA_TOKEN }])
      const tokens = [
        await store.replaceLink(ids[ANA] ?? '', NEXT_LINK),
        await store.replaceLink(ids[ANA] ?? '', NEXT_LINK),
        await store.startWithLink(BEN, FIRST_LINK),
      ]
      expect(new Set(tokens).size).toBe(3)
      expect(await store.findByLinkToken(tokens[0] ?? '')).toBeNull()
    })

    it('replaces no link for an id it never gave', async () => {
      const { store, ids } = await harness.seed([{ email: ANA, token: ANA_TOKEN }])
      const unknown = String(Number(ids[ANA]) + 1000)
      for (const id of ['', 'not-an-id', unknown]) {
        await expect(store.replaceLink(id, NEXT_LINK)).rejects.toThrow()
      }
      expect(await store.findByLinkToken(ANA_TOKEN)).toMatchObject({ id: ids[ANA], sendCount: 0 })
    })

    it('confirms once: true for the write that confirmed, false after, with the welcome claimed', async () => {
      const { store, ids } = await harness.seed([
        { email: ANA, token: ANA_TOKEN, tokenExpiresAt: EXPIRES_AT },
        { email: BEN, token: BEN_TOKEN, tokenExpiresAt: EXPIRES_AT },
      ])
      const ana = ids[ANA] ?? ''

      expect(await store.confirmOnce(ana, CLICKED_AT)).toBe(true)
      expect(await store.confirmOnce(ana, LATER)).toBe(false)
      expect(await store.findByLinkToken(ANA_TOKEN)).toMatchObject({
        confirmedAt: CLICKED_AT,
        welcomeSentAt: CLICKED_AT,
      })
      // The other record is untouched
      expect(await store.findByLinkToken(BEN_TOKEN)).toMatchObject({
        confirmedAt: null,
        welcomeSentAt: null,
      })
    })

    it('confirms nothing that was confirmed already', async () => {
      const { store, ids } = await harness.seed([
        { email: BEN, token: BEN_TOKEN, confirmedAt: CONFIRMED_AT },
      ])
      expect(await store.confirmOnce(ids[BEN] ?? '', CLICKED_AT)).toBe(false)
      expect(await store.findByLinkToken(BEN_TOKEN)).toMatchObject({ confirmedAt: CONFIRMED_AT })
    })

    it('of two confirms at once, exactly one is true', async () => {
      const { store, ids } = await harness.seed([{ email: ANA, token: ANA_TOKEN }])
      const ana = ids[ANA] ?? ''
      const wins = await Promise.all([
        store.confirmOnce(ana, CLICKED_AT),
        store.confirmOnce(ana, LATER),
      ])
      expect(wins.filter(Boolean)).toHaveLength(1)
      const { confirmedAt } = (await store.findByLinkToken(ANA_TOKEN)) ?? {}
      expect([CLICKED_AT, LATER]).toContain(confirmedAt)
    })

    it('confirms nothing for an id it never gave', async () => {
      const { store, ids } = await harness.seed([{ email: ANA, token: ANA_TOKEN }])
      const unknown = String(Number(ids[ANA]) + 1000)
      for (const id of ['', 'not-an-id', '-1', '1.5', unknown]) {
        expect(await store.confirmOnce(id, CLICKED_AT)).toBe(false)
      }
      expect(await store.findByLinkToken(ANA_TOKEN)).toMatchObject({ confirmedAt: null })
    })
  })
}
