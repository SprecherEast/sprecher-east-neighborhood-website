import type { ImageRef } from '@/platform/lib'

import type {
  ArchiveBlockProps,
  CallToActionBlockProps,
  ContentBlockProps,
  MapBlockProps,
  SectionBlockProps,
} from './blocks'
import type { PageHeroProps } from './hero'

/*
 * A page as the site draws it, in its own words (decision 0026 §3.1 item 10). Blocks that other
 * areas own, and the archive block's post query, which News reads, are carried as type
 * parameters: the core passes them on as they were stored and never looks inside, and their
 * owners map them where the areas meet (0008, 0013).
 */

/**
 * Any page-builder block, read only for its type, which picks its component. Another area's block
 * (a guest) is carried as stored and read no further.
 */
export type AnyBlock = { blockType: string }

/** A page's search-engine fields, with the link-preview picture as our own image */
type PageMeta = {
  title: string | null
  description: string | null
  image: ImageRef | null
}

/** One page, with the layout's blocks of type `Block`: only what the route and its metadata read */
export type PageDetail<Block> = {
  slug: string
  title: string
  /** `null` when the page draws no hero */
  hero: PageHeroProps | null
  layout: Block[]
  /** The photo drawn faded behind the page, or `null` (#777) */
  backdrop: ImageRef | null
  /** `null` when the page has no search-engine fields */
  meta: PageMeta | null
}

/** A section of a page: its items hold blocks of the same kind (an interface, so the type can refer to itself) */
interface PageSectionBlock<Guest extends AnyBlock, PostQuery> extends SectionBlockProps<
  PageLayoutBlock<Guest, PostQuery>
> {
  blockType: 'section'
}

/**
 * One block of a page's layout: site's own blocks as plain props, each with its `blockType`, or
 * a `Guest`, another area's block. `PostQuery` is the archive block's post query, for News.
 */
export type PageLayoutBlock<Guest extends AnyBlock, PostQuery> =
  | (ContentBlockProps & { blockType: 'content' })
  | (CallToActionBlockProps & { blockType: 'cta' })
  | (ArchiveBlockProps & { blockType: 'archive'; postQuery: PostQuery })
  | (MapBlockProps & { blockType: 'mapBlock' })
  | PageSectionBlock<Guest, PostQuery>
  | Guest
