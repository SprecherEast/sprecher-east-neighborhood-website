import type { Payload, PayloadRequest } from 'payload'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { toItemId } from '@/platform/payload/storedId'
import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'
import { sha256Hex } from '@/platform/payload/sha256'

import type { ConfirmationStore } from '../domain/ports'
import { hashLinkToken } from './linkToken'
import {
  describeConfirmationStoreContract,
  type ConfirmationStoreHarness,
} from '../testing/confirmationStoreContract'

/** The adapter, loaded after Payload boots: the config reads its environment when it is imported. */
const loadAdapter = async () => (await import('./adapter')).verificationAdapter

/** Empties the collection, so each case starts from nothing. */
const clearConfirmations = (payload: Payload) =>
  payload.delete({
    collection: 'email-confirmations',
    where: { id: { exists: true } },
    overrideAccess: true,
    context: NO_REVALIDATE,
  })

/**
 * The Payload store against the storage port's contract, on in-memory SQLite. `pick` chooses which
 * of the adapter's stores runs it: the page's, or the one bound to a hook's request.
 */
async function payloadHarness(
  pick: (
    adapter: Awaited<ReturnType<typeof loadAdapter>>,
    payload: Payload,
  ) => ConfirmationStore,
): Promise<ConfirmationStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  const store = pick(await loadAdapter(), payload)
  const write = { overrideAccess: true, context: NO_REVALIDATE }

  return {
    async seed(records) {
      await clearConfirmations(payload)
      const ids = new Map<string, string>()
      for (const { email, token, confirmedAt = null, tokenExpiresAt = null, lastSentAt } of records) {
        const data = { email, tokenHash: sha256Hex(token), confirmedAt, tokenExpiresAt, lastSentAt }
        const { id } = await payload.create({ collection: 'email-confirmations', data, ...write })
        ids.set(email, toItemId(id))
      }
      return { store, ids: Object.fromEntries(ids) }
    },
  }
}

/** A hook's request: the store runs inside it, as it does for a Confirm click. */
const hookRequest = (payload: Payload) => ({ payload }) as PayloadRequest

describeConfirmationStoreContract('the Payload store', () =>
  payloadHarness((adapter) => adapter.confirmations),
)

describeConfirmationStoreContract('the Payload store on a hook’s request', () =>
  payloadHarness((adapter, payload) => adapter.confirmationsFor(hookRequest(payload))),
)

describe('the Payload store’s confirm', () => {
  it('sets the record’s last change too, which the database adapter does not', async () => {
    const { payload } = await bootPayload()
    const adapter = await loadAdapter()
    await clearConfirmations(payload)
    const { id } = await payload.create({
      collection: 'email-confirmations',
      data: { email: 'ana@example.com', tokenHash: sha256Hex('a'.repeat(43)) },
      overrideAccess: true,
    })
    const at = '2030-01-01T00:00:00.000Z'

    expect(await adapter.confirmationsFor(hookRequest(payload)).confirmOnce(toItemId(id), at)).toBe(
      true,
    )
    const doc = await payload.findByID({ collection: 'email-confirmations', id, overrideAccess: true })
    expect(doc).toMatchObject({ confirmedAt: at, welcomeSentAt: at, updatedAt: at })
  }, 60_000)
})

describe('the Payload store’s links', () => {
  it('keeps only the hash of each token it hands out, with when the link was sent', async () => {
    const { payload } = await bootPayload()
    const store = (await loadAdapter()).confirmationsFor(hookRequest(payload))
    await clearConfirmations(payload)
    const stored = async () =>
      (
        await payload.find({
          collection: 'email-confirmations',
          showHiddenFields: true,
          overrideAccess: true,
        })
      ).docs
    const link = {
      sendCount: 1,
      sendWindowStart: '2030-01-01T00:00:00.000Z',
      expiresAt: '2030-01-02T00:00:00.000Z',
      sentAt: '2030-01-01T00:00:00.000Z',
    }

    const first = await store.startWithLink('cy@example.com', link)
    const [row] = await stored()
    expect(row).toMatchObject({
      email: 'cy@example.com',
      tokenHash: hashLinkToken(first),
      tokenExpiresAt: link.expiresAt,
      lastSentAt: link.sentAt,
    })
    expect(JSON.stringify(await stored())).not.toContain(first)

    const later = { ...link, sendCount: 2, sentAt: '2030-01-01T05:00:00.000Z' }
    const newer = await store.replaceLink(toItemId(row?.id ?? 0), later)
    expect(await stored()).toEqual([
      expect.objectContaining({ tokenHash: hashLinkToken(newer), lastSentAt: later.sentAt }),
    ])
    expect(JSON.stringify(await stored())).not.toContain(newer)
  }, 60_000)
})

describe('the Payload store’s retention deletes', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  /**
   * Ana's unconfirmed record, whose last link went before the cutoff, and a store on a hook's
   * request whose next delete first lets `meanwhile` change her record, as a request running at the
   * same time would between the store's read and its delete.
   */
  async function raced(meanwhile: (store: ConfirmationStore, id: string) => Promise<unknown>) {
    const { payload } = await bootPayload()
    const store = (await loadAdapter()).confirmationsFor(hookRequest(payload))
    await clearConfirmations(payload)
    const { id } = await payload.create({
      collection: 'email-confirmations',
      data: { email: 'ana@example.com', lastSentAt: '2030-01-01T00:00:00.000Z' },
      overrideAccess: true,
    })
    const deleteRows = payload.db.deleteMany.bind(payload.db)
    const changed = vi.fn(meanwhile)
    vi.spyOn(payload.db, 'deleteMany').mockImplementationOnce(async (args) => {
      await changed(store, toItemId(id))
      return deleteRows(args)
    })
    const left = async () =>
      (await payload.count({ collection: 'email-confirmations', overrideAccess: true })).totalDocs
    return { store, changed, left }
  }

  const CUTOFF = '2030-01-03T00:00:00.000Z'

  it('keeps a record that got a new link between the read and the delete, uncounted', async () => {
    const { store, changed, left } = await raced((store, id) =>
      store.replaceLink(id, {
        sendCount: 1,
        sendWindowStart: CUTOFF,
        expiresAt: '2030-01-04T00:00:00.000Z',
        sentAt: CUTOFF,
      }),
    )
    expect(await store.deleteUnconfirmedLastSentBefore(CUTOFF)).toBe(0)
    expect(changed).toHaveBeenCalledOnce()
    expect(await left()).toBe(1)
  }, 60_000)

  it('keeps a record confirmed between the read and the delete, uncounted', async () => {
    const { store, changed, left } = await raced((store, id) =>
      store.confirmOnce(id, '2030-01-02T00:00:00.000Z'),
    )
    expect(await store.deleteUnconfirmedLastSentBefore(CUTOFF)).toBe(0)
    expect(changed).toHaveBeenCalledOnce()
    expect(await left()).toBe(1)
  }, 60_000)
})
