import type { Payload } from 'payload'

import { markdownConverters } from '@/platform/payload/testing/markdownConverters'
import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'

import {
  describeDirectoryStoreContract,
  type DirectoryStoreHarness,
} from '../testing/directoryStoreContract'

/**
 * The Payload store, as `data/adapter.ts` binds it, against the Directory storage port's contract,
 * on in-memory SQLite. A hidden entry is a draft that was never published.
 */
async function payloadHarness(): Promise<DirectoryStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { directory } = (await import('./adapter')).directoryAdapter
  const { toLexical } = markdownConverters(payload)
  const write = { overrideAccess: true, context: NO_REVALIDATE }
  const status = (hidden = false) => (hidden ? ('draft' as const) : ('published' as const))

  return {
    async seed({ faq = [], resources = [] }) {
      for (const collection of ['faq', 'resources'] as const) {
        await payload.delete({ collection, where: { id: { exists: true } }, ...write })
      }
      for (const { question, category, order, hidden } of faq) {
        const data = { question, answer: toLexical(question), category, order, _status: status(hidden) }
        await payload.create({ collection: 'faq', data, ...write })
      }
      for (const { title, category, order, hidden } of resources) {
        const data = { title, category, order, _status: status(hidden) }
        await payload.create({ collection: 'resources', data, ...write })
      }
      return directory
    },
  }
}

describeDirectoryStoreContract('the Payload store', payloadHarness)
