import type { PageHeroProps } from './hero'
import type { FooterContent, HeaderNavLink } from './nav'
import type { PageDetail } from './page'
import type { LinkedItem, RedirectDestination } from './redirect'
import type { PageSitemapEntry } from './types'

/*
 * The Site pages storage port (decision 0026 §3.2, #1915): what the site asks of a store of CMS
 * pages, in its own words. A store holds the pages a visitor may see, and only those: drafts,
 * versions and publishing stay inside the store that keeps them, and the editor's preview is a
 * store of its own that only the composition root (`server.ts`) picks, in draft mode. The contract
 * tests (`testing/pageStoreContract.ts`) hold every store to it. `Block` is a layout block as the
 * store gives it (`PageLayoutBlock` in `page.ts`, with other areas' blocks carried as stored).
 */

export type PageStore<Block> = {
  /** The page a visitor may see at `slug`, or `null` when none has it. */
  getBySlug(slug: string): Promise<PageDetail<Block> | null>

  /** Every page a visitor may see, once each: its slug and last edit, for static pages and the sitemap. */
  listSlugs(): Promise<PageSitemapEntry[]>
}

/**
 * The editor's preview: one page by slug, as its latest edit stands, drafts included. Not a
 * visitor's view, so not part of `PageStore`: only the composition root uses it, when the request
 * is a preview.
 */
export type PagePreviewStore<Block> = Pick<PageStore<Block>, 'getBySlug'>

/**
 * The header's and footer's links (#1916), resolved: in the editor's order, as plain `href`,
 * `label` and `external`, with a link that has no address or whose target can't be resolved left
 * out. A header item keeps its usable submenu links as `children`, and with none it is a plain
 * link. The store leaves every such link in, whatever page it opens: which ones a screen draws
 * beside its own buttons is the screen's choice. The contract tests
 * (`testing/navigationStoreContract.ts`) hold every store to it.
 */
export type NavigationStore = {
  /** The header's items, each a link or a menu of links. */
  getHeaderLinks(): Promise<HeaderNavLink[]>

  /** The footer's links, and the forum's address as stored. */
  getFooter(): Promise<FooterContent>
}

/**
 * The redirects editors set, and the ones a rename leaves (#1917): where the redirect that starts
 * at an address leads. A store goes by what the editor chose, an address or an item, and gives
 * `null` when no redirect starts there or it leads nowhere. The contract tests
 * (`testing/redirectStoreContract.ts`) hold every store to it.
 */
export type RedirectStore = {
  /** Where the redirect that starts at `address` leads, or `null`. */
  findFrom(address: string): Promise<RedirectDestination | null>
}

/**
 * The address of an item a redirect leads to, as a visitor may see it (#1917). `null` for a draft,
 * a deleted item, one the visitor may not read, and one whose slug isn't one safe part of an
 * address, so a redirect never shows a draft or leads off the site.
 */
export type ItemAddresses = {
  /** The address `item` is published at, or `null`. */
  addressOf(item: LinkedItem): Promise<string | null>
}

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its stores (pages,
 * the preview, the navigation, the redirects and the addresses they lead to), and the translator
 * of a stored hero (`StoredHero`, the adapter's own shape) for the starter home page, which
 * doesn't come from the store. `data/adapter.ts` exports exactly one value of this type, and
 * nothing else.
 */
export type SitePagesAdapter<Block, StoredHero> = {
  pages: PageStore<Block>
  preview: PagePreviewStore<Block>
  navigation: NavigationStore
  redirects: RedirectStore
  itemAddresses: ItemAddresses
  toHero(stored: StoredHero): PageHeroProps | null
}
