import type { RequiredDataFromCollectionSlug } from 'payload'

import { p, root } from '../../src/endpoints/seed/helpers/lexical'

// The posts the Past news test reads (#1817): one more than a page of news whose day has passed,
// so Past news shows "Load more", each still open at its own address

/** A News page holds 12 posts (`POSTS_PAGE_SIZE`); one more puts "Load more" under them. */
export const PAST_POST_COUNT = 13

export const pastPostSlug = (index: number) => `past-news-check-${index + 1}`
export const pastPostTitle = (index: number) => `Past news check ${index + 1}`

/** A published post that was current until a day in 2020, so it is Past news from then on. */
export const pastPost = (index: number): RequiredDataFromCollectionSlug<'posts'> => ({
  slug: pastPostSlug(index),
  title: pastPostTitle(index),
  _status: 'published',
  publishedAt: new Date(Date.UTC(2020, 0, 1 + index, 12)).toISOString(),
  // As the admin's day-only picker saves a day: noon UTC
  activeUntil: new Date(Date.UTC(2020, 0, 2 + index, 12)).toISOString(),
  content: root([p('A notice whose day has passed. It stays here for the record.')]),
})
