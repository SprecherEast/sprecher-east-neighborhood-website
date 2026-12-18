import 'server-only'

import type { Page } from '@/payload-types'

import type { SitePagesAdapter } from '../domain/ports'
import { getFooterContent, getHeaderLinks } from './globals'
import { getItemAddress } from './documents'
import { type toPageDetail, toPageHeroProps } from './mappers'
import { getPageBySlug, getPageDraftBySlug, listPageSlugs } from './pages'
import { findRedirectFrom } from './redirects'

/** One block of a page's layout as the Payload store gives it */
type StoredPageBlock = ReturnType<typeof toPageDetail>['layout'][number]

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` may import, exporting one value of the port's `SitePagesAdapter`
 * type and nothing else (lint and the scan hold it to that). No query leaves data/ except as a
 * store's method.
 */
export const sitePagesAdapter: SitePagesAdapter<StoredPageBlock, Page['hero']> = {
  // Pages a visitor may see
  pages: { getBySlug: getPageBySlug, listSlugs: listPageSlugs },
  // The editor's preview: the latest draft, behind draft mode in server.ts
  preview: { getBySlug: getPageDraftBySlug },
  // The header's and footer's links, uncached: server.ts caches them until an editor saves
  navigation: { getHeaderLinks, getFooter: getFooterContent },
  // The redirects and the addresses their items are published at, uncached: server.ts caches them
  redirects: { findFrom: findRedirectFrom },
  itemAddresses: { addressOf: getItemAddress },
  // The starter home page's hero, which doesn't come from the store
  toHero: toPageHeroProps,
}
