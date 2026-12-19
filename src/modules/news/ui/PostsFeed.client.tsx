'use client'

import React, { useCallback } from 'react'

import { EmptyState } from '@/platform/ui/EmptyState'
import { LoadMoreFooter, useLoadMore } from '@/platform/ui/LoadMore.client'
import type { FeedPage } from '@/platform/lib'

import { loadMorePosts } from '../actions'
import type { NewsShelf } from '../domain/current'
import type { PostSummary } from '../domain/types'
import { newsListHref } from './newsListHref'
import { newsListText } from './newsListText'
import { PostGrid } from './PostGrid'

/**
 * A shelf's posts, loading more as the reader scrolls: the News list's, or Past news's (#1817).
 * Each card links to the post's own address, whichever shelf it is on.
 */
export const PostsFeed: React.FC<{ initial: FeedPage<PostSummary>; shelf?: NewsShelf }> = ({
  initial,
  shelf = 'current',
}) => {
  const load = useCallback((cursor: string) => loadMorePosts(cursor, shelf), [shelf])
  const feed = useLoadMore(initial, load)
  const text = newsListText(shelf)

  if (feed.total === 0) {
    return (
      <div className="container">
        <EmptyState title={text.empty} description={text.emptyHint} />
      </div>
    )
  }

  return (
    <div className="container">
      <PostGrid posts={feed.items} headingLevel="h2" />
      <LoadMoreFooter
        noun={text.noun}
        shownCount={feed.items.length}
        firstItemNumber={feed.firstItemNumber}
        total={feed.total}
        hasMore={feed.hasMore}
        status={feed.status}
        autoLoad={feed.autoLoad}
        onLoadMore={feed.loadMore}
        fallbackHref={newsListHref(shelf, feed.nextPage)}
      />
    </div>
  )
}
