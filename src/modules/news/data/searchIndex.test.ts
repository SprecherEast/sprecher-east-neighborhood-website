import type { Payload } from 'payload'

import { bootPayload, NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { describeSearchIndexContract, type SearchIndexHarness } from '../testing/contract/search'

/**
 * The Payload adapter's search index against the contract, on in-memory SQLite with the search
 * plugin as configured: each entry is a published post or event, which the plugin copies into the
 * index as it is saved. An entry copied without a slug is made by clearing the slug of the copy.
 */
async function payloadHarness(): Promise<SearchIndexHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { search } = (await import('./adapter')).newsAdapter
  const write = { overrideAccess: true, context: NO_REVALIDATE }

  return {
    async seed(entries) {
      for (const collection of ['posts', 'events', 'search'] as const) {
        await payload.delete({ collection, where: { id: { exists: true } }, ...write })
      }
      for (const [index, entry] of entries.entries()) {
        const fields = {
          title: entry.title,
          slug: entry.slug ?? `no-slug-${index}`,
          content: paragraph('Text.'),
          meta: { title: entry.metaTitle, description: entry.description },
          _status: 'published' as const,
        }
        const doc =
          entry.kind === 'post'
            ? await payload.create({ collection: 'posts', data: fields, ...write })
            : await payload.create({
                collection: 'events',
                data: { ...fields, date: '2027-03-01T12:00:00.000Z', cancelled: entry.cancelled },
                ...write,
              })
        if (entry.slug === null) {
          await payload.update({
            collection: 'search',
            where: {
              'doc.value': { equals: doc.id },
              'doc.relationTo': { equals: entry.kind === 'post' ? 'posts' : 'events' },
            },
            data: { slug: null },
            ...write,
          })
        }
      }
      return search
    },
  }
}

describeSearchIndexContract('the Payload adapter', payloadHarness)
