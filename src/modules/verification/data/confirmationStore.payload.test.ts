import type { Payload, PayloadRequest } from 'payload'
import { describe, expect, it } from 'vitest'

import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'
import { sha256Hex } from '@/platform/payload/sha256'

import type { ConfirmationStore } from '../domain/ports'
import {
  describeConfirmationStoreContract,
  type ConfirmationStoreHarness,
} from '../testing/confirmationStoreContract'

/** The adapter, loaded after Payload boots: the config reads its environment when it is imported. */
const loadAdapter = async () => (await import('./adapter')).verificationAdapter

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
  let ids = new Map<string, string>()

  return {
    async seed(records) {
      await payload.delete({ collection: 'email-confirmations', where: { id: { exists: true } }, ...write })
      ids = new Map()
      for (const { email, token, confirmedAt = null, tokenExpiresAt = null } of records) {
        const data = { email, tokenHash: sha256Hex(token), confirmedAt, tokenExpiresAt }
        const { id } = await payload.create({ collection: 'email-confirmations', data, ...write })
        ids.set(email, toItemId(id))
      }
      return { store, ids: Object.fromEntries(ids) }
    },
    async replaceLink(email, token) {
      const id = toStoredId(ids.get(email) ?? '')
      if (id === null) throw new Error(`no seeded record for ${email}`)
      await payload.update({
        collection: 'email-confirmations',
        id,
        data: { tokenHash: sha256Hex(token) },
        ...write,
      })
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
    await payload.delete({
      collection: 'email-confirmations',
      where: { id: { exists: true } },
      overrideAccess: true,
    })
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
