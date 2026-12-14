import { describe, expect, it } from 'vitest'

import {
  ANA,
  ANA_TOKEN,
  BEN,
  BEN_TOKEN,
  CLICKED_AT,
  CONFIRMED_AT,
  CY,
  FIRST_LINK,
  justAfter,
  LATER,
  NEWER_TOKEN,
  NEXT_LINK,
  type ConfirmationStoreHarness,
} from './confirmationStoreFixtures'

/*
 * The storage port's contract for retention (#1897), part of the one suite
 * (`confirmationStoreContract.ts`): an unconfirmed record goes once its newest link was sent before
 * the cutoff, a confirmed one is listed once it was confirmed before it, and each delete checks its
 * condition again, so a record that no longer matches stays and is not counted.
 */

/** The retention cases, on the harness the suite set up. */
export function describeRetentionCases(harnessOf: () => ConfirmationStoreHarness) {
  describe('retention', () => {
    it('deletes an unconfirmed record whose last link went before the cutoff, and counts it', async () => {
      const { store } = await harnessOf().seed([
        { email: ANA, token: ANA_TOKEN, lastSentAt: CONFIRMED_AT },
        { email: BEN, token: BEN_TOKEN, lastSentAt: CLICKED_AT },
        { email: CY, token: NEWER_TOKEN, lastSentAt: LATER },
      ])

      expect(await store.deleteUnconfirmedLastSentBefore(CLICKED_AT)).toBe(1)

      expect(await store.findByAddress(ANA)).toBeNull()
      // Sent at the cutoff or after: not yet
      expect(await store.findByAddress(BEN)).toMatchObject({ email: BEN })
      expect(await store.findByAddress(CY)).toMatchObject({ email: CY })
    })

    it('deletes no confirmed record, and none with no link sent, for the unconfirmed rule', async () => {
      const { store } = await harnessOf().seed([
        { email: ANA, token: ANA_TOKEN, confirmedAt: CONFIRMED_AT, lastSentAt: CONFIRMED_AT },
        { email: BEN, token: BEN_TOKEN, lastSentAt: null },
      ])

      expect(await store.deleteUnconfirmedLastSentBefore(LATER)).toBe(0)

      expect(await store.findByAddress(ANA)).toMatchObject({ confirmedAt: CONFIRMED_AT })
      expect(await store.findByAddress(BEN)).toMatchObject({ email: BEN })
    })

    it('reads the last-sent time from the newest link: the first one, then its replacement', async () => {
      const { store, ids } = await harnessOf().seed([
        { email: ANA, token: ANA_TOKEN, lastSentAt: CONFIRMED_AT },
      ])
      await store.replaceLink(ids[ANA] ?? '', NEXT_LINK)
      await store.startWithLink(BEN, FIRST_LINK)

      // Ana's last link went at LATER now, Ben's first at CLICKED_AT
      expect(await store.deleteUnconfirmedLastSentBefore(LATER)).toBe(1)
      expect(await store.findByAddress(BEN)).toBeNull()
      expect(await store.findByAddress(ANA)).toMatchObject({ email: ANA })

      expect(await store.deleteUnconfirmedLastSentBefore(justAfter(LATER))).toBe(1)
      expect(await store.findByAddress(ANA)).toBeNull()
    })

    it('lists the records confirmed before the cutoff, with their address, and no other', async () => {
      const { store, ids } = await harnessOf().seed([
        { email: ANA, token: ANA_TOKEN, confirmedAt: CONFIRMED_AT },
        { email: BEN, token: BEN_TOKEN, confirmedAt: CLICKED_AT },
        { email: CY, token: NEWER_TOKEN, lastSentAt: CONFIRMED_AT },
      ])

      expect(await store.listConfirmedBefore(CLICKED_AT)).toEqual([{ id: ids[ANA], address: ANA }])
      const listed = await store.listConfirmedBefore(justAfter(CLICKED_AT))
      expect(listed.map(({ address }) => address).sort()).toEqual([ANA, BEN])
      expect(await store.listConfirmedBefore(CONFIRMED_AT)).toEqual([])
    })

    it('deletes the listed records still confirmed before the cutoff, and counts only those', async () => {
      const { store, ids } = await harnessOf().seed([
        { email: ANA, token: ANA_TOKEN, confirmedAt: CONFIRMED_AT },
        { email: BEN, token: BEN_TOKEN, confirmedAt: LATER },
        { email: CY, token: NEWER_TOKEN, lastSentAt: CONFIRMED_AT },
      ])
      const named = [ids[ANA] ?? '', ids[BEN] ?? '', ids[CY] ?? '']

      // Ben was confirmed after the cutoff and Cy never was: both stay, uncounted
      expect(await store.deleteStillConfirmedBefore(named, CLICKED_AT)).toBe(1)

      expect(await store.findByAddress(ANA)).toBeNull()
      expect(await store.findByAddress(BEN)).toMatchObject({ confirmedAt: LATER })
      expect(await store.findByAddress(CY)).toMatchObject({ email: CY })
    })

    it('deletes nothing for an empty list, or for ids it never gave', async () => {
      const { store, ids } = await harnessOf().seed([
        { email: ANA, token: ANA_TOKEN, confirmedAt: CONFIRMED_AT },
      ])
      const unknown = String(Number(ids[ANA]) + 1000)

      expect(await store.deleteStillConfirmedBefore([], LATER)).toBe(0)
      expect(await store.deleteStillConfirmedBefore(['', 'not-an-id', unknown], LATER)).toBe(0)

      expect(await store.findByAddress(ANA)).toMatchObject({ confirmedAt: CONFIRMED_AT })
    })

    it('counts a record once when its id is named twice', async () => {
      const { store, ids } = await harnessOf().seed([
        { email: ANA, token: ANA_TOKEN, confirmedAt: CONFIRMED_AT },
      ])
      const ana = ids[ANA] ?? ''
      expect(await store.deleteStillConfirmedBefore([ana, ana], LATER)).toBe(1)
      expect(await store.findByAddress(ANA)).toBeNull()
    })
  })
}
