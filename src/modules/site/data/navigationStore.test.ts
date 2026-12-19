import type { Payload } from 'payload'

import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'

import {
  describeNavigationStoreContract,
  type NavigationStoreHarness,
  type SeedLink,
} from '../testing/navigationStoreContract'

/**
 * The Payload adapter against the navigation store's contract, on in-memory SQLite. A link to a
 * page references a published page; a link to a deleted page references one that is deleted once
 * the header and footer are saved, as an editor deleting a linked page leaves it.
 */
async function payloadHarness(): Promise<NavigationStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { navigation } = (await import('./adapter')).sitePagesAdapter
  const write = { overrideAccess: true, context: NO_REVALIDATE }

  const createPage = async (slug: string) => {
    const data = {
      slug,
      title: slug,
      hero: { type: 'none' as const },
      layout: [{ blockType: 'cta' as const }],
      _status: 'published' as const,
    }
    return (await payload.create({ collection: 'pages', data, ...write })).id
  }

  return {
    async seed({ pages = [], header = [], footer = {} }) {
      await payload.delete({ collection: 'pages', where: { id: { exists: true } }, ...write })
      const ids = new Map<string, number>()
      for (const slug of pages) ids.set(slug, await createPage(slug))
      const deleted: number[] = []

      const toLink = async ({ label, to }: SeedLink) => {
        if ('address' in to) {
          return { type: 'custom' as const, label, url: to.address, newTab: Boolean(to.newTab) }
        }
        let id = 'page' in to ? ids.get(to.page) : undefined
        if (id === undefined) {
          id = await createPage(`deleted-${deleted.length}`)
          deleted.push(id)
        }
        return { type: 'reference' as const, label, reference: { relationTo: 'pages' as const, value: id } }
      }

      const navItems = []
      for (const { subItems = [], ...item } of header) {
        const children = []
        for (const sub of subItems) children.push({ link: await toLink(sub) })
        navItems.push({ link: await toLink(item), subItems: children })
      }
      await payload.updateGlobal({ slug: 'header', data: { navItems }, ...write })

      const footerItems = []
      for (const link of footer.links ?? []) footerItems.push({ link: await toLink(link) })
      const forumUrl = footer.forumAddress ?? null
      await payload.updateGlobal({ slug: 'footer', data: { navItems: footerItems, forumUrl }, ...write })

      // Deleted after the save, as an editor deleting a page a link names leaves it
      for (const id of deleted) await payload.delete({ collection: 'pages', id, ...write })
      return navigation
    },
  }
}

describeNavigationStoreContract('the Payload adapter', payloadHarness)
