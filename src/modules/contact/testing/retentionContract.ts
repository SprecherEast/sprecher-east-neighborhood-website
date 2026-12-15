import { beforeEach, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { SubmissionStore } from '../domain/ports'
import type { ContactHarness, SeedForm, SeedSubmission } from './contactContract'

/*
 * The retention part of Contact forms' storage contract (#274, #1883), run by
 * `describeContactContract` on every store: which messages a retention window has passed, the
 * forms and senders the rules read, and a delete that checks again as it deletes. No case names the
 * store it runs on.
 */

const HOUR = 60 * 60 * 1000
const NOW = Date.parse('2026-10-24T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()
/** A day more than 12 calendar months before NOW. */
const OVER_A_YEAR = iso(Date.parse('2025-10-23T12:00:00.000Z'))

const ASKS_EMAIL: SeedForm = {
  key: 'contact',
  emails: [],
  fields: [{ blockType: 'email', name: 'email' }],
}
const SURVEY: SeedForm = {
  key: 'survey',
  emails: [],
  fields: [{ blockType: 'text', name: 'name' }],
}

const sent = (
  key: string,
  createdAt: string,
  senderEmail: string | null,
  emailConfirmed: boolean | null,
  more: Partial<SeedSubmission> = {},
): SeedSubmission => ({
  key,
  form: 'contact',
  senderEmail,
  emailConfirmed,
  heldEmails: null,
  createdAt,
  ...more,
})

const MESSAGES: SeedSubmission[] = [
  sent('waitedTooLong', iso(NOW - 49 * HOUR), 'ana@example.com', false),
  sent('stillWaiting', iso(NOW - 47 * HOUR), 'ana@example.com', false),
  sent('confirmedRecently', iso(NOW - 49 * HOUR), 'ben@example.com', true),
  sent('confirmedLongAgo', OVER_A_YEAR, 'cy@example.com', true),
  sent('heldLongAgo', OVER_A_YEAR, 'dee@example.com', true, { retentionHold: true }),
  sent('heldWaiting', iso(NOW - 72 * HOUR), 'eve@example.com', false, { retentionHold: true }),
  // Stored before #183 recorded the sender: no address, and no answer either way
  sent('beforeSenders', iso(NOW - 49 * HOUR), null, null),
  sent('survey', iso(NOW - 49 * HOUR), null, false, { form: 'survey' }),
]

const sortedIds = (ids: readonly ItemId[]) => [...ids].sort((a, b) => a.localeCompare(b))
const sortedSet = (set: ReadonlySet<string>) => [...set].sort((a, b) => a.localeCompare(b))

/** The retention cases, on the store the contract's harness gives. */
export function describeRetentionContract(harness: () => ContactHarness) {
  describe('retention', () => {
    let store: SubmissionStore
    let formIds: Record<string, ItemId>
    let ids: Record<string, ItemId>
    const idsOf = (...keys: string[]) => sortedIds(keys.map((key) => ids[key] ?? ''))
    const oldEnough = async () =>
      sortedIds((await store.oldEnoughToDelete(NOW)).map(({ id }) => id))

    beforeEach(async () => {
      ;({
        store,
        formIds,
        submissionIds: ids,
      } = await harness().seed([ASKS_EMAIL, SURVEY], MESSAGES))
    }, 60_000)

    it('gives the messages a window has passed, not on hold, with only what the rules read', async () => {
      const found = await store.oldEnoughToDelete(NOW)
      expect(sortedIds(found.map(({ id }) => id))).toEqual(
        idsOf('waitedTooLong', 'confirmedLongAgo', 'beforeSenders', 'survey'),
      )
      expect(found.find(({ id }) => id === ids.beforeSenders)).toEqual({
        id: ids.beforeSenders,
        createdAt: iso(NOW - 49 * HOUR),
        form: formIds.contact,
        senderEmail: null,
        emailConfirmed: null,
        retentionHold: false,
      })
    })

    it('gives the forms that ask for an email', async () => {
      expect([...(await store.formsAskingForEmail())]).toEqual([formIds.contact])
    })

    it('gives the addresses that sent a message since a moment, from that moment on', async () => {
      expect(sortedSet(await store.sendersSince(iso(NOW - 47 * HOUR)))).toEqual(['ana@example.com'])
      expect(sortedSet(await store.sendersSince(iso(NOW - 72 * HOUR)))).toEqual([
        'ana@example.com',
        'ben@example.com',
        'eve@example.com',
      ])
    })

    it('deletes only the messages still past their window and not on hold, and says how many went', async () => {
      const asked = idsOf('waitedTooLong', 'confirmedLongAgo', 'heldLongAgo', 'stillWaiting')
      expect(await store.deleteStillExpired(asked, NOW)).toBe(2)
      expect(await oldEnough()).toEqual(idsOf('beforeSenders', 'survey'))
      expect(
        sortedSet(
          await store.sendersWithMessages(['ana@example.com', 'cy@example.com', 'dee@example.com']),
        ),
      ).toEqual(['ana@example.com', 'dee@example.com'])
    })

    it('keeps a message its sender confirmed between the read and the delete', async () => {
      const read = await oldEnough()
      await store.markConfirmed('ana@example.com')
      expect(await store.deleteStillExpired(read, NOW)).toBe(3)
      expect(await oldEnough()).toEqual([])
      expect(sortedSet(await store.sendersWithMessages(['ana@example.com']))).toEqual([
        'ana@example.com',
      ])
    })

    it('treats a message id it never gave as naming nothing, and deletes nothing for none', async () => {
      expect(await store.deleteStillExpired(['not-an-id'], NOW)).toBe(0)
      expect(await store.deleteStillExpired([], NOW)).toBe(0)
      expect(await oldEnough()).toHaveLength(4)
    })

    it('answers only the addresses that still have a message', async () => {
      const kept = await store.sendersWithMessages(['cy@example.com', 'gone@example.com'])
      expect(sortedSet(kept)).toEqual(['cy@example.com'])
      expect((await store.sendersWithMessages([])).size).toBe(0)
    })
  })
}
