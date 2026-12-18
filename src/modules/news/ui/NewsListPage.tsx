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
  /** The numbered page shown: 1 for `/posts` or `/past-news`, more for their no-JavaScript pages */
  page: number
  /** The page's posts (`findPostPage`) */
  posts: FeedPage<PostSummary>
  /** Whether Past news holds a post, so the News list links to it (#1817) */
  hasPastNews: boolean
}

/**
 * The News list or Past news (#1817), or one of their crawlable no-JavaScript pages: page 1 loads
 * more as you scroll, and its "Load more" links to the next numbered page when JavaScript is
 * unavailable. The News list ends with the link to Past news while Past news holds a post. A page
 * past the end is not found.
 */
export function NewsListPage({ shelf, page, posts, hasPastNews }: NewsListPageProps) {
  if (page > 1 && page > posts.pageCount) notFound()
  const text = newsListText(shelf, page)

  return (
    <div className={PAGE_SHELL}>
      <PageHeader
        eyebrow={text.eyebrow}
        title={text.title}
        description={text.description}
        backLink={page > 1 ? { href: newsListHref(shelf), label: text.backLink } : undefined}
      />

      <PostsFeed shelf={shelf} initial={posts} />

      {shelf === 'current' && <PastNewsLink shown={hasPastNews} />}
    </div>
  )
}
