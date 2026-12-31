import { documentHref } from '@/platform/lib/documentHref'

import { inMemoryNavigationStore, type FakeNavLink } from './inMemoryNavigationStore'
import { describeNavigationStoreContract, type SeedLink } from './navigationStoreContract'

/**
 * The in-memory fake against the navigation store's contract. A link to a page holds that page's
 * address, as an editor's link resolves to it; a link to a deleted page holds none.
 */
function toFakeLink({ label, to }: SeedLink): FakeNavLink {
  if ('page' in to) return { label, href: documentHref('pages', to.page) }
  if ('address' in to) return { label, href: to.address, external: Boolean(to.newTab) }
  return { label, href: null }
}

describeNavigationStoreContract('the in-memory fake', async () => ({
  seed: async ({ header = [], footer = {} }) =>
    inMemoryNavigationStore({
      header: header.map(({ subItems = [], ...item }) => ({
        ...toFakeLink(item),
        children: subItems.map(toFakeLink),
      })),
      footer: { links: (footer.links ?? []).map(toFakeLink), forumAddress: footer.forumAddress },
    }),
}))
