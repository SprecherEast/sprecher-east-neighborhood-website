import type { BandBackdrop, ImageRef, ItemId, RichTextValue } from '@/platform/lib'

/** A category a post belongs to, as cards and the post hero name it. */
export type PostCategory = {
  /** The store's id, opaque (`ItemId`) */
  id: ItemId
  title: string
}

/**
 * Where a post's news came from first (#483), as readers see it: a name, and a link to the
 * original when the post has a safe one (an absolute http or https address).
 */
export type PostSource = {
  name: string
  url: string | null
}

/** What a summary is: a post, or an event, which search results list beside posts (#200). */
export type PostKind = 'post' | 'event'

/** What a post card or sidebar item shows. */
export type PostSummary = {
  /**
   * The store's id, opaque (`ItemId`): the post's, or in search results the search entry's own,
   * which is no post's id
   */
  id: ItemId
  /** What the card links to: the screens make its page's address from this and the slug */
  kind: PostKind
  slug: string
  title: string
  publishedAt: string | null
  categories: PostCategory[]
  /** The search-engine description, which cards also show as the post's summary */
  description: string | null
  /** The share image, which cards also use */
  image: ImageRef | null
  /** Where the news came from, or `null` for the site's own posts */
  source: PostSource | null
  /**
   * The last day, `YYYY-MM-DD`, the post is current news (#1817, `current.ts`), or `null` for no
   * end; always `null` in search results, which list every post
   */
  currentUntil: string | null
  /** True only for a cancelled event in search results, which cards mark "Cancelled" (#471) */
  cancelled?: boolean
}

/** Everything the post page shows, including its search-engine fields. */
export type PostDetail = PostSummary & {
  /** A post page is always a post's */
  kind: 'post'
  heroImage: ImageRef | null
  /** The photo behind the title band, one crop per screen size; `null` keeps the plain band (#1024) */
  backdrop: BandBackdrop | null
  content: RichTextValue
  /** Author names, in the order editors set them */
  authors: string[]
  /** The related posts the reader may see, in the order editors set them */
  relatedPosts: PostSummary[]
  createdAt: string
  updatedAt: string
  meta: {
    title: string | null
    description: string | null
    image: ImageRef | null
  }
}

/** A published post's address and last edit, for static pages and the sitemap. */
export type PostSitemapEntry = {
  slug: string
  updatedAt: string
}

/**
 * What a link from another owner's content to a post stands for (decision 0026 rule D2, #1879):
 * the post's opaque id and its slug, from which a screen makes its address. The links themselves
 * are declared in `cms/dataLinks.ts`.
 */
export type PostReference = {
  id: ItemId
  slug: string
}
