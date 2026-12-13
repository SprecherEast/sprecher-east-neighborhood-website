import type { PageHeroProps } from './hero'
import type { PageDetail } from './page'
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
 * What a storage adapter offers the composition root (decision 0026, rule L12): its stores, and the
 * translator of a stored hero (`StoredHero`, the adapter's own shape) for the starter home page,
 * which doesn't come from the store. `data/adapter.ts` exports exactly one value of this type, and
 * nothing else.
 */
export type SitePagesAdapter<Block, StoredHero> = {
  pages: PageStore<Block>
  preview: PagePreviewStore<Block>
  toHero(stored: StoredHero): PageHeroProps | null
}
