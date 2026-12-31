import type {
  FeedMore,
  FeedPage,
  ItemId,
  PostChanges,
  PostDraft,
  SuggestedPost,
  Suggestions,
} from '@/platform/lib'

import type { ArchiveRequest } from './archive'
import type { AuthorName } from './authors'
import type { PostBookmark } from './bookmark'
import type { NewsShelf } from './current'
import type { TopIssuesBlockProps } from './topIssues'
import type { PostDetail, PostSitemapEntry, PostSummary } from './types'

/*
 * The News read port (decision 0026 §3.2, #1876): what the use cases ask of a store of posts, in
 * their own words. A store holds the posts a visitor may see, and only those: a draft, a post taken
 * back and an edit not yet published stay inside the store that keeps them, and editor preview is
 * the Payload adapter's business, not this contract's. The contract tests
 * (`testing/postStoreContract.ts`) hold every store to it.
 *
 * Order: the News list runs newest first; posts published at the same instant run the one added
 * later first, so the order is total and "Load more" skips and repeats nothing (#125); a post with
 * no date comes after every dated one.
 *
 * Ids (a post's, a category's) are the kernel's opaque `ItemId`: the use cases only hand back an id
 * a store gave, and a store treats an id it never gave as naming nothing, never as an error. Paging
 * results are the kernel's `FeedPage` and `FeedMore`, in the site's own words (#1826).
 *
 * Every method that lists or counts posts takes one query object, so a later filter is one more
 * field of it. The News list's paging and its count take a `PostListing`, as Events' take an
 * `EventListing`: which shelf a listing holds (the News list's current posts, or Past news) and the
 * day it is read on, the "current until" rule's (#1817, `current.ts`). `findLatest` lists current
 * posts only, on the day it is given; a post's own page, its related posts and the sitemap keep
 * every post, whatever its day.
 */

/**
 * Which posts a listing holds: the shelf, read on `today` (the site-timezone date as midnight UTC,
 * `startOfToday()`).
 */
export type PostListing = { shelf: NewsShelf; today: string }

export type PostStore = {
  /** Page `page` of a listing, `limit` a page (its `pageSize`), in the listing's order. */
  findPage(query: PostListing & { page: number; limit: number }): Promise<FeedPage<PostSummary>>

  /**
   * The `limit` posts that follow `after`, a bookmark this store returned, in the listing's order;
   * and how many the listing holds now. A post that left the listing meanwhile makes it skip and
   * repeat nothing else (#125).
   */
  findAfter(
    query: PostListing & { after: PostBookmark; limit: number },
  ): Promise<FeedMore<PostSummary>>

  /**
   * The newest `limit` posts current on `today`, leaving out `excludeIds`, and only those in one of
   * `categoryIds` when any are given.
   */
  findLatest(query: {
    today: string
    limit: number
    excludeIds?: readonly ItemId[]
    categoryIds?: readonly ItemId[]
  }): Promise<PostSummary[]>

  /**
   * The post at `slug`, or `null` when no post a visitor may see has it. Its related posts are the
   * ones a visitor may see, in the order editors set them; its authors are names, in that order
   * too.
   */
  getBySlug(slug: string): Promise<PostDetail | null>

  /**
   * The slug of the post a visitor may see with this `id`, or `null` for a draft, a post taken
   * back, a deleted one and an id the store never gave. Another area's redirect asks it to land a
   * visitor on a post (#1919); the address is made at the edge (`ui/postHref.ts`).
   */
  findSlug(id: ItemId): Promise<string | null>

  /** Every post's slug and last edit, for static pages and the sitemap. */
  listSlugs(): Promise<PostSitemapEntry[]>

  /** How many posts the listing holds. */
  countPublished(listing: PostListing): Promise<number>
}

/**
 * The editor's preview: one post by slug, as its latest edit stands, drafts included. Not a
 * visitor's view, so not part of `PostStore`: only the composition root uses it, when the request
 * is a preview.
 */
export type PostPreviewStore = Pick<PostStore, 'getBySlug'>

/**
 * The search index (#1877): entries for the posts and events a visitor may see, as the search page
 * lists them. A query matches an entry when one of its fields (title, slug, search-engine title or
 * description) holds every word of the query, in any order and any case; an empty query matches
 * every entry. Entries come in the index's order, the one indexed last first. An entry keeps no
 * date; it says whether it is a post or an event, and marks a cancelled event. An entry with no
 * slug has no page to link to and is left out. The contract tests (`testing/contract/search.ts`)
 * hold every index to this.
 */
export type SearchIndex = {
  /** At most `limit` entries matching `query`, in the index's order. */
  find(query: string, limit: number): Promise<PostSummary[]>
}

/**
 * Who wrote a post (#1880). Accounts are Accounts's and private, so News asks for its authors'
 * names and nothing else: `namesOf` gives, for each id that names an account, its id and name, in
 * no particular order, and leaves out an id with no account, or whose account can't be read. News
 * imports nothing from Accounts: the composition root (`src/payload.config.ts`) binds Accounts's
 * account reference to this. The kernel's account names contract
 * (`src/platform/lib/testing/accountNamesContract.ts`) holds the fake and Accounts's read to it.
 */
export type AuthorNames = {
  namesOf(ids: readonly ItemId[]): Promise<AuthorName[]>
}

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its stores, and the
 * translators of the blocks it stores: an archive block (`StoredArchive`, the adapter's own shape)
 * into the use case's request, and a "top issues" block (`StoredTopIssues`) into what it draws, or
 * `null` when nothing is left to draw. `data/adapter.ts` exports exactly one value of this type,
 * and nothing else.
 */
export type NewsAdapter<StoredArchive, StoredTopIssues> = {
  posts: PostStore
  preview: PostPreviewStore
  search: SearchIndex
  toArchiveRequest(block: StoredArchive): ArchiveRequest
  toTopIssues(block: StoredTopIssues): TopIssuesBlockProps | null
}

/*
 * The News suggestion port (decision 0026 §3.2, #1871): how AI agent access files a suggested post
 * and acts on one the owner names, in the contract's own words (`src/platform/lib/suggestions.ts`).
 * `cms/suggestions.ts` binds the Payload store to it; `testing/suggestionsContract.ts` holds every
 * store to it.
 */
export type PostSuggestions = Suggestions<SuggestedPost, PostDraft, PostChanges>
