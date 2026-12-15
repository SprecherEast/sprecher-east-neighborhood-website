// Server-only entry: the use cases pages call, and the components pages render. The screens' page
// addresses are made in ui/ and applied here, out of the use cases (#1827).
import 'server-only'

import * as postPage from './application/getPostBySlug'
import { withPostHref } from './ui/postHref'

/** The post at `slug` with its page's address, which the page's metadata names, or `null`. */
export async function getPostBySlug(slug: string) {
  const post = await postPage.getPostBySlug(slug)
  return post && withPostHref(post)
}

export { findArchivePosts } from './application/findArchivePosts'
export { findPostPage, findSearchResults, listPostSlugs } from './data/queries'
export { findRecentPosts } from './application/findRecentPosts'
export { listPostPageNumbers } from './application/listPostPageNumbers'
export { toTopIssuesBlockProps } from './data/mappers'

export { PostGrid } from './ui/PostGrid'
export { postByline, postHeaderProps } from './ui/postHeader'
export { postJsonLd } from './ui/postJsonLd'
export { PostsFeed } from './ui/PostsFeed.client'
export { SearchBox } from './ui/SearchBox.client'
export { SidebarPosts } from './ui/SidebarPosts'
export { TopIssuesBlock } from './ui/TopIssuesBlock'
