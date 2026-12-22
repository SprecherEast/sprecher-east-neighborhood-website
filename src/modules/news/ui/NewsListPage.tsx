import { notFound } from 'next/navigation'
import React from 'react'

import type { FeedPage } from '@/platform/lib'
import { PAGE_SHELL } from '@/platform/ui/layoutSizes'
import { PageHeader } from '@/platform/ui/PageHeader'

import type { NewsShelf } from '../domain/current'
import type { PostSummary } from '../domain/types'
import { newsListHref } from './newsListHref'
import { newsListText } from './newsListText'
import { PastNewsLink } from './PastNewsLink'
import { PostsFeed } from './PostsFeed.client'

type NewsListPageProps = {
  shelf: NewsShelf
  /**
   * The numbered no-JavaScript page shown (`/posts/page/<n>`, 1 included), or none for the shelf's
   * own page (`/posts` or `/past-news`), which shows the first posts
   */
  page?: number
  /** The page's posts (`findPostPage`) */
  posts: FeedPage<PostSummary>
  /** Whether Past news holds a post, so the News list links to it (#1817) */
  hasPastNews: boolean
}

/**
 * The News list or Past news (#1817), or one of their crawlable no-JavaScript pages: page 1 loads
 * more as you scroll, and its "Load more" links to the next numbered page when JavaScript is
 * unavailable. The News list ends with the link to Past news while Past news holds a post. A
 * numbered page names its number and links back to its shelf, and Past news's own page links back
 * to the News list; a page past the end is not found.
 */
export function NewsListPage({ shelf, page, posts, hasPastNews }: NewsListPageProps) {
  if (page !== undefined && page > 1 && page > posts.pageCount) notFound()
  const text = newsListText(shelf, page)

  return (
    <div className={PAGE_SHELL}>
      <PageHeader
        eyebrow={text.eyebrow}
        title={text.title}
        description={text.description}
        backLink={backLinkFor(shelf, page, text.backLink)}
      />

      <PostsFeed shelf={shelf} initial={posts} />

      {shelf === 'current' && <PastNewsLink shown={hasPastNews} />}
    </div>
  )
}

/** A numbered page leads back to its shelf; Past news's own page leads back to the News list. */
function backLinkFor(shelf: NewsShelf, page: number | undefined, label: string) {
  if (page !== undefined) return { href: newsListHref(shelf), label }
  if (shelf === 'past')
    return { href: newsListHref('current'), label: newsListText('current').backLink }
  return undefined
}
