import type { Payload } from 'payload'

import { bootPayload, NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { describePageStoreContract, type PageStoreHarness } from '../testing/pageStoreContract'

/**
 * The Payload adapter against the Site pages storage port's contract, on in-memory SQLite. A
 * hidden page is a draft that was never published; an unpublished edit is a newer draft of a
 * published one.
 */
async function payloadHarness(): Promise<PageStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { pages, preview } = (await import('./adapter')).sitePagesAdapter
  const write = { overrideAccess: true, context: NO_REVALIDATE }

  return {
    async seed(seeds) {
      await payload.delete({ collection: 'pages', where: { id: { exists: true } }, ...write })
      for (const { slug, title, hidden, description, heroText, unpublishedEdit } of seeds) {
        const data = {
          slug,
          title,
          hero: heroText ? { type: 'lowImpact' as const, richText: paragraph(heroText) } : { type: 'none' as const },
          // As SEEDED_LAYOUT: one call to action, with no text or links
          layout: [{ blockType: 'cta' as const }],
          ...(description && { meta: { description } }),
          _status: hidden ? ('draft' as const) : ('published' as const),
        }
        const { id } = await payload.create({ collection: 'pages', data, ...write })
        // A later edit saved as a draft, not published
        if (unpublishedEdit) {
          const edit = { ...unpublishedEdit, _status: 'draft' as const }
          await payload.update({ collection: 'pages', id, data: edit, draft: true, ...write })
        }
      }
      return { pages, preview }
    },
  }
}

describePageStoreContract('the Payload adapter', payloadHarness)
