// Server-only entry: the composition root. It binds the page, navigation and redirect stores to the
// Payload adapter and exports the use cases pages call, and the components pages and layouts render
// (decision 0026 §1.4 and §3.2). The per-request memo (`platform/service/next`), Next.js's draft
// mode and its data cache stay here, at the edge.
import 'server-only'

import { unstable_cache } from 'next/cache'
import { draftMode } from 'next/headers'
import { createElement, type ReactNode } from 'react'

import { oncePerRequest } from '@/platform/service/next'

import * as forum from './application/getForumUrl'
import * as redirectTarget from './application/getRedirectTarget'
import { joinItemAddresses } from './application/joinItemAddresses'
import {
  globalCacheTag,
  linkedItemCacheTag,
  LOOKUP_CACHE_SECONDS,
  REDIRECTS_CACHE_TAG,
} from './domain/cacheTags'
import type {
  ItemAddresses,
  NavigationStore,
  OtherItemAddresses,
  RedirectStore,
} from './domain/ports'
import { sitePagesAdapter } from './data/adapter'
import type { PageBlockComponents as BlockComponentsOf } from './ui/RenderBlocks'
import { PayloadRedirects as RedirectView } from './ui/PayloadRedirects'
import { SiteFooter as FooterView } from './ui/SiteFooter'
import { SiteHeaderBar } from './ui/SiteHeaderBar.client'

const { pages, preview, navigation, redirects, pageAddresses } = sitePagesAdapter

/**
 * The header and footer, each cached until an editor saves it: saving expires its tag
 * (`cms/revalidateGlobal.ts`). The keys are the store's own (`header-links`, `footer-content`), so
 * an entry cached before the store gave plain links is never read as one (#1916).
 */
const cachedNavigation: NavigationStore = {
  getHeaderLinks: unstable_cache(() => navigation.getHeaderLinks(), ['header-links'], {
    tags: [globalCacheTag('header')],
  }),
  getFooter: unstable_cache(() => navigation.getFooter(), ['footer-content'], {
    tags: [globalCacheTag('footer')],
  }),
}

/**
 * Where a redirect leads, cached until a redirect is saved (`cms/revalidateRedirects.ts`), with
 * the address it starts at in the key, and for at most `LOOKUP_CACHE_SECONDS`, in case a visit
 * cached it while a save was still being committed. The key is the store's own
 * (`redirect-destination`), so an entry cached as the whole stored list is never read as one
 * (#1917).
 */
const cachedRedirects: RedirectStore = {
  findFrom: unstable_cache(
    (address: string) => redirects.findFrom(address),
    ['redirect-destination'],
    { tags: [REDIRECTS_CACHE_TAG], revalidate: LOOKUP_CACHE_SECONDS },
  ),
}

/**
 * The page at `slug`, or `null`, read once per request (the page and its metadata): in draft mode,
 * the editor's preview of its latest edit; otherwise the published page a visitor may see. A plain
 * read, so the store's own method, with no use case between (decision 0016).
 */
export const getPageBySlug = oncePerRequest(async (slug: string) =>
  (await draftMode()).isEnabled ? preview.getBySlug(slug) : pages.getBySlug(slug),
)

/** Every published page's address and last edit, for static pages and the sitemap. */
export const listPageSlugs = () => pages.listSlugs()

/** A stored hero as the site draws it, for the starter home page shown before the seed. */
export const toSiteHero = sitePagesAdapter.toHero

/** The forum's address from the footer, or `null` when it may not be linked. */
export const getForumUrl = () => forum.getForumUrl(cachedNavigation)

/**
 * The site header: the editors' links, with the account links as slots from the layout, which
 * composes the Accounts area (decision 0008): `accountMenu` for the desktop bar,
 * `mobileAccountMenu` for the mobile menu.
 */
export async function SiteHeader(slots: { accountMenu: ReactNode; mobileAccountMenu: ReactNode }) {
  return createElement(SiteHeaderBar, { links: await cachedNavigation.getHeaderLinks(), ...slots })
}

/** The site footer: the editors' links, then the forum link. */
export async function SiteFooter() {
  return createElement(FooterView, await cachedNavigation.getFooter())
}

/**
 * The component that follows the redirect editors set for `url`, or the one a rename left, at
 * render time: a match sends the visitor on; with none, the page answers 404, unless
 * `disableNotFound` (a page that exists renders it to honour redirects set over it).
 *
 * The addresses of the posts and events a redirect may lead to are their owners' to give, so the
 * app shell hands them in (decision 0008, #1919); the address of an item is cached under the
 * item's own tag, which taking an address expires (`cms/rememberOldAddresses.ts`), and for at most
 * `LOOKUP_CACHE_SECONDS`; other edits show up in time. Keyed by the store's words, so an entry that
 * held the stored item is never read as an address.
 */
export function createRedirects(others: OtherItemAddresses) {
  const itemAddresses = joinItemAddresses(pageAddresses, others)
  const cachedItemAddresses: ItemAddresses = {
    addressOf: (item) =>
      unstable_cache(() => itemAddresses.addressOf(item), ['item-address', item.type, item.id], {
        tags: [linkedItemCacheTag(item)],
        revalidate: LOOKUP_CACHE_SECONDS,
      })(),
  }

  return async function PayloadRedirects(props: { url: string; disableNotFound?: boolean }) {
    const target = await redirectTarget.getRedirectTarget(
      cachedRedirects,
      cachedItemAddresses,
      props.url,
    )
    return createElement(RedirectView, { target, disableNotFound: props.disableNotFound })
  }
}

export { ForumPrompt } from './ui/ForumPrompt'
export { ArchiveBlock } from './ui/ArchiveBlock'
export { CallToActionBlock } from './ui/CallToActionBlock'
export { ContentBlock } from './ui/ContentBlock'
export { MapBlock } from './ui/MapBlock'
export { PageHero } from './ui/PageHero'
export { RenderBlocks } from './ui/RenderBlocks'

/** One block of a page's layout, as the page `getPageBySlug` gives holds it */
type SitePageBlock = NonNullable<Awaited<ReturnType<typeof getPageBySlug>>>['layout'][number]

/** The block registry's shape: one component for each block type a page can hold (0008) */
export type PageBlockComponents = BlockComponentsOf<SitePageBlock>
