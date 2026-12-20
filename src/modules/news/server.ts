// Server-only entry: the composition root. It binds the use cases to the Payload adapter and
// exports them, and the components pages render (decision 0026 §1.4 and §3.2). The per-request
// memo (`platform/service/next`), Next.js's draft mode and the clock (today in the site timezone,
// for "Current until", #1817) stay here, at the edge, out of the use cases; so do the screens' page
// addresses, made in ui/ (#1827). It imports data/adapter.ts and no other data/ file (rule L12):
// search and "top issues" come through the adapter too (#1877).
import 'server-only'

import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound } from 'next/navigation'
import { createElement } from 'react'

import { parsePageNumber } from '@/platform/lib'
import type { ItemId } from '@/platform/lib'
import { startOfToday } from '@/platform/lib/timezone'
import { oncePerRequest } from '@/platform/service/next'

import { newsAdapter } from './data/adapter'
import type { NewsShelf } from './domain/current'
import * as archive from './application/findArchivePosts'
import * as pastNews from './application/hasPastNews'
import * as listing from './application/findPostPage'
import * as pageNumbers from './application/listPostPageNumbers'
import * as recent from './application/findRecentPosts'
import * as search from './application/findSearchResults'
import { NewsListPage as NewsList } from './ui/NewsListPage'
import { newsListText } from './ui/newsListText'
import { postAddress, withPostHref } from './ui/postHref'

const { posts, preview, search: searchIndex, toArchiveRequest, toTopIssues } = newsAdapter

/**
 * A numbered page of a shelf today: the News list (`/posts` and its no-JavaScript pages) or Past
 * news (`/past-news` and its pages, #1817).
 */
export const findPostPage = (shelf: NewsShelf, page: number) =>
  listing.findPostPage(posts, startOfToday(), shelf, page)

/** Whether Past news holds a post today, so the News list links to it (#1817). */
export const hasPastNews = () => pastNews.hasPastNews(posts, startOfToday())

/** The posts an archive block lists, from the block as it is stored. */
export const findArchivePosts = (block: Parameters<typeof toArchiveRequest>[0]) =>
  archive.findArchivePosts(posts, startOfToday(), toArchiveRequest(block))

/** "You May Also Like" on a post's page. */
export const findRecentPosts = (post: Parameters<typeof recent.findRecentPosts>[2]) =>
  recent.findRecentPosts(posts, startOfToday(), post)

/**
 * The post at `slug`, or `null`, read once per request (the page and its metadata): in draft mode,
 * the editor's preview of its latest draft; otherwise what a visitor may see.
 */
const findPostBySlug = oncePerRequest(async (slug: string) =>
  (await draftMode()).isEnabled ? preview.getBySlug(slug) : posts.getBySlug(slug),
)

/** The post at `slug` with its page's address, which the page's metadata names, or `null`. */
export async function getPostBySlug(slug: string) {
  const post = await findPostBySlug(slug)
  return post && withPostHref(post)
}

/**
 * The address of the post with `id` as a visitor may see it, or `null` for a draft, a deleted post
 * or an id no post has: how another area's redirect lands a visitor on a post (#1919).
 */
export const findPostAddress = async (id: ItemId) => postAddress(await posts.findSlug(id))

/** Every post's address and last edit, for static pages and the sitemap. */
export const listPostSlugs = () => posts.listSlugs()

/** The numbers of a shelf's pages today, for static pages. */
export const listPostPageNumbers = (shelf: NewsShelf) =>
  pageNumbers.listPostPageNumbers(posts, startOfToday(), shelf)

/**
 * A shelf's numbered pages as a route's static params; none when the store can't be read at build
 * time, and each page is then rendered on its first visit.
 */
export async function postPageParams(shelf: NewsShelf) {
  try {
    const numbers = await listPostPageNumbers(shelf)
    return numbers.map((pageNumber) => ({ pageNumber: String(pageNumber) }))
  } catch (error) {
    console.error(`[news] ${shelf} page numbers failed; falling back to []`, error)
    return []
  }
}

/**
 * The News list or Past news (#1817), its own page or numbered page `page`, with its posts read:
 * and, on the News list, whether Past news holds a post, for the link under it.
 */
export async function NewsListPage({ shelf, page }: { shelf: NewsShelf; page?: number }) {
  const [shown, past] = await Promise.all([
    findPostPage(shelf, page ?? 1),
    shelf === 'current' ? hasPastNews() : false,
  ])
  return createElement(NewsList, { shelf, page, posts: shown, hasPastNews: past })
}

type NumberedPageArgs = { params: Promise<{ pageNumber: string }> }

/**
 * A shelf's crawlable no-JavaScript pages (`/posts/page/<n>`, `/past-news/page/<n>`, #1817): the
 * route's page, its tab title and its static params, one definition for both shelves. Its list
 * page loads more as you scroll, and its "Load more" links here when JavaScript is unavailable.
 */
export function numberedNewsListRoute(shelf: NewsShelf) {
  return {
    async Page({ params }: NumberedPageArgs) {
      const page = parsePageNumber((await params).pageNumber)
      if (page === null) notFound()
      return createElement(NewsListPage, { shelf, page })
    },
    async generateMetadata({ params }: NumberedPageArgs): Promise<Metadata> {
      const page = parsePageNumber((await params).pageNumber) ?? 1
      return { title: newsListText(shelf, page).metaTitle }
    },
    generateStaticParams: () => postPageParams(shelf),
  }
}

/** The search page's results for `query` (`parseSearchQuery`): posts and events, the first 12. */
export const findSearchResults = (query: string) => search.findSearchResults(searchIndex, query)

/**
 * "Top issues" as it draws, from the block as it is stored, or `null` when nothing is left to draw
 * (#484): the page-block registry's name for the adapter's translator.
 */
export const toTopIssuesBlockProps = (block: Parameters<typeof toTopIssues>[0]) =>
  toTopIssues(block)

export { newsListText }
export { PostGrid } from './ui/PostGrid'
export { postByline, postHeaderProps } from './ui/postHeader'
export { postJsonLd } from './ui/postJsonLd'
export { SearchBox } from './ui/SearchBox.client'
export { SidebarPosts } from './ui/SidebarPosts'
export { TopIssuesBlock } from './ui/TopIssuesBlock'
