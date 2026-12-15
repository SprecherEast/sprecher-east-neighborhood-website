// Server-only entry: the composition root. It binds the page store to the Payload adapter and
// exports the use cases pages call, and the components pages and layouts render (decision 0026 §1.4
// and §3.2). The per-request memo (`platform/service/next`) and Next.js's draft mode stay here, at
// the edge.
import 'server-only'

import { draftMode } from 'next/headers'

import { oncePerRequest } from '@/platform/service/next'

import { sitePagesAdapter } from './data/adapter'
import type { PageBlockComponents as BlockComponentsOf } from './ui/RenderBlocks'

const { pages, preview } = sitePagesAdapter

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

export { getForumUrl } from './application/getForumUrl'

export { ForumPrompt } from './ui/ForumPrompt'
export { ArchiveBlock } from './ui/ArchiveBlock'
export { CallToActionBlock } from './ui/CallToActionBlock'
export { ContentBlock } from './ui/ContentBlock'
export { MapBlock } from './ui/MapBlock'
export { PageHero } from './ui/PageHero'
export { PayloadRedirects } from './ui/PayloadRedirects'
export { RenderBlocks } from './ui/RenderBlocks'
export { SiteFooter } from './ui/SiteFooter'
export { SiteHeader } from './ui/SiteHeader'

/** One block of a page's layout, as the page `getPageBySlug` gives holds it */
type SitePageBlock = NonNullable<Awaited<ReturnType<typeof getPageBySlug>>>['layout'][number]

/** The block registry's shape: one component for each block type a page can hold (0008) */
export type PageBlockComponents = BlockComponentsOf<SitePageBlock>
