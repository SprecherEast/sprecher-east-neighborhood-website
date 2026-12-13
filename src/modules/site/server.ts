// Server-only entry: the use cases pages call, and the components pages and layouts render.
import 'server-only'

import type { getPageBySlug } from './application/getPageBySlug'
import type { PageBlockComponents as BlockComponentsOf } from './ui/RenderBlocks'

export { getPageBySlug, toSiteHero } from './application/getPageBySlug'
export { listPageSlugs } from './data/pages'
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

/** One block of a page's layout, as the page the use case gives holds it */
type SitePageBlock = NonNullable<Awaited<ReturnType<typeof getPageBySlug>>>['layout'][number]

/** The block registry's shape: one component for each block type a page can hold (0008) */
export type PageBlockComponents = BlockComponentsOf<SitePageBlock>
