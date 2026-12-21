import type { HeaderNavLink, NavLink } from '../domain/nav'
import type { NavigationStore } from '../domain/ports'

/**
 * An in-memory store of the header's and footer's links, for tests of what reads them. Links are
 * kept as an editor left them, a link that goes nowhere included (`href: null`); the store answers
 * as the port promises. The contract tests (`navigationStoreContract.ts`) hold it to the real
 * store's behavior.
 */

/** A link as the fake keeps it: `href` is `null` for one that goes nowhere. */
export type FakeNavLink = { label: string; href: string | null; external?: boolean }

/** A header item as the fake keeps it, with the submenu links under it. */
export type FakeHeaderItem = FakeNavLink & { children?: FakeNavLink[] }

/** What the fake holds. Anything left out is empty. */
export type FakeNavigation = {
  header?: FakeHeaderItem[]
  footer?: { links?: FakeNavLink[]; forumAddress?: string | null }
}

/** The links that go somewhere, as plain links, in order. */
const usable = (links: FakeNavLink[]): NavLink[] =>
  links.flatMap(({ label, href, external = false }) => (href ? [{ href, label, external }] : []))

export function inMemoryNavigationStore({
  header = [],
  footer = {},
}: FakeNavigation = {}): NavigationStore {
  return {
    getHeaderLinks: async () =>
      header.flatMap((item): HeaderNavLink[] => {
        const [link] = usable([item])
        if (!link) return []
        const children = usable(item.children ?? [])
        return [children.length > 0 ? { ...link, children } : link]
      }),
    getFooter: async () => ({
      links: usable(footer.links ?? []),
      // An empty address is none, as the Payload adapter gives it
      forumAddress: footer.forumAddress || null,
    }),
  }
}
