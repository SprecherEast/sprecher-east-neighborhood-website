// Server-only entry: the composition root. It binds the use cases to the Payload adapter and
// exports them, and the components pages render (decision 0026 §1.4 and §3.2). The per-request
// memo (`platform/service/next`) and Next.js's draft mode stay here, at the edge, out of the use
// cases; so do the screens' page addresses, made in ui/ (#1827). Search and "top issues" still
// come straight from data/ until they join the adapter (#1877).
import 'server-only'

import { draftMode } from 'next/headers'

import type { ItemId } from '@/platform/lib'
import { oncePerRequest } from '@/platform/service/next'

import { newsAdapter } from './data/adapter'
import * as archive from './application/findArchivePosts'
import * as listing from './application/findPostPage'
import * as pageNumbers from './application/listPostPageNumbers'
import * as recent from './application/findRecentPosts'
import { postAddress, withPostHref } from './ui/postHref'

const { posts, preview, toArchiveRequest } = newsAdapter

/** A numbered page of the News list: `/posts` and its no-JavaScript pages. */
export const findPostPage = (page: number) => listing.findPostPage(posts, page)

/** The posts an archive block lists, from the block as it is stored. */
export const findArchivePosts = (block: Parameters<typeof toArchiveRequest>[0]) =>
  archive.findArchivePosts(posts, toArchiveRequest(block))

/** "You May Also Like" on a post's page. */
export const findRecentPosts = (post: Parameters<typeof recent.findRecentPosts>[1]) =>
  recent.findRecentPosts(posts, post)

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

/** The numbers of the News list's pages, for static pages. */
export const listPostPageNumbers = () => pageNumbers.listPostPageNumbers(posts)

export { findSearchResults } from './data/queries'
export { toTopIssuesBlockProps } from './data/mappers'

export { PostGrid } from './ui/PostGrid'
export { postByline, postHeaderProps } from './ui/postHeader'
export { postJsonLd } from './ui/postJsonLd'
export { PostsFeed } from './ui/PostsFeed.client'
export { SearchBox } from './ui/SearchBox.client'
export { SidebarPosts } from './ui/SidebarPosts'
export { TopIssuesBlock } from './ui/TopIssuesBlock'
