import type { Payload } from 'payload'

import { bootPayload, NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { describeSearchIndexContract, type SearchIndexHarness } from '../testing/contract/search'

/**
 * The Payload adapter's search index against the contract, on in-memory SQLite with the search
 * plugin as configured: each entry is a post or event saved as an editor saves it (published, a
 * draft, taken back, or with a later edit waiting), which the plugin copies into the index or
 * leaves out as it is saved; its categories are saved first and the entry holds their ids. An
 * entry copied without a slug is made by clearing the slug of the copy.
 */
async function payloadHarness(): Promise<SearchIndexHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { search } = (await import('./adapter')).newsAdapter
  // Saved at depth 0, as the admin saves: the sync then gets each category as an id
  const write = { overrideAccess: true, context: NO_REVALIDATE, depth: 0 }

  return {
    async seed(entries) {
      for (const collection of ['posts', 'events', 'search', 'categories'] as const) {
        await payload.delete({ collection, where: { id: { exists: true } }, ...write })
      }
      // Each category once, saved before the entries filed under it, which hold only its id
      const categoryIds = new Map<string, number>()
      for (const title of new Set(entries.flatMap(({ categories = [] }) => categories))) {
        const { id } = await payload.create({
          collection: 'categories',
          data: { title, slug: title.toLowerCase() },
          ...write,
        })
        categoryIds.set(title, id)
      }
      for (const [index, entry] of entries.entries()) {
        const fields = {
          title: entry.title,
          slug: entry.slug ?? `no-slug-${index}`,
          content: paragraph('Text.'),
          meta: { title: entry.metaTitle, description: entry.description },
          categories: (entry.categories ?? []).flatMap((title) => categoryIds.get(title) ?? []),
          _status: entry.hidden === 'draft' ? ('draft' as const) : ('published' as const),
        }
        const collection = entry.kind === 'post' ? 'posts' : 'events'
        const doc =
          entry.kind === 'post'
            ? await payload.create({ collection, data: fields, ...write })
            : await payload.create({
                collection: 'events',
                data: { ...fields, date: '2027-03-01T12:00:00.000Z', cancelled: entry.cancelled },
                ...write,
              })
        if (entry.hidden === 'taken-back') {
          await payload.update({ collection, id: doc.id, data: { _status: 'draft' }, ...write })
        }
        // A later edit saved as a draft, not published
        if (entry.unpublishedEdit) {
          const edit = { ...entry.unpublishedEdit, _status: 'draft' as const }
          await payload.update({ collection, id: doc.id, data: edit, draft: true, ...write })
        }
        if (entry.slug === null) {
          await payload.update({
            collection: 'search',
            where: {
              'doc.value': { equals: doc.id },
              'doc.relationTo': { equals: collection },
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
