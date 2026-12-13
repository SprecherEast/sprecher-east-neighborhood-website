import type { Payload } from 'payload'

import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'
import { sha256Hex } from '@/platform/lib/sha256'

import {
  describeConfirmationStoreContract,
  type ConfirmationStoreHarness,
} from '../testing/confirmationStoreContract'

/** The Payload store against the storage port's contract, on in-memory SQLite. */
async function payloadHarness(): Promise<ConfirmationStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { confirmations: store } = (await import('./adapter')).verificationAdapter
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

describeConfirmationStoreContract('the Payload store', payloadHarness)
