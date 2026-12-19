import { message } from '@/platform/lib/messages'

import type { NewsShelf } from '../domain/current'

/*
 * What the News list and Past news say (#1817), from the message catalog
 * (`platform/lib/messages/news.ts`): the page's heading, a numbered page's eyebrow and its way back,
 * the empty state and what "Load more" calls the posts.
 */

const KEY = { current: 'news.list', past: 'news.pastNews' } as const satisfies Record<
  NewsShelf,
  string
>

/**
 * A shelf's wording. `page` is the numbered page shown (`/posts/page/<n>`, 1 included), and none
 * for the shelf's own page (`/posts`), which names no number.
 */
export function newsListText(shelf: NewsShelf, page?: number) {
  const key = KEY[shelf]
  const numbered = page === undefined ? undefined : { page: String(page) }

  return {
    eyebrow: numbered ? message(`${key}.pageEyebrow`, numbered) : message(`${key}.eyebrow`),
    title: message(`${key}.title`),
    /** The browser tab's title */
    metaTitle: numbered ? message(`${key}.pageTitle`, numbered) : message(`${key}.title`),
    metaDescription: message(`${key}.metaDescription`),
    /** A line under the heading: what the page holds, said only where it isn't obvious */
    description: shelf === 'past' ? message('news.pastNews.description') : undefined,
    backLink: message(`${key}.backLink`),
    empty: message(`${key}.empty`),
    emptyHint: message(`${key}.emptyHint`),
    noun: message(`${key}.noun`),
  }
}
