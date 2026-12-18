import type { PostListing } from './ports'

/** Posts per page on the News list (`/posts`), its numbered pages and each "Load more". */
export const POSTS_PAGE_SIZE = 12

/** The News list (`/posts`): every post a visitor may see, until #1817 gives it a shelf. */
export const NEWS_LIST: PostListing = {}
