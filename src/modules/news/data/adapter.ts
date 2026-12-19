import 'server-only'

import type { NewsAdapter } from '../domain/ports'
import { toArchiveRequest, type StoredArchiveBlock } from './mappers'
import {
  countPublishedPosts,
  findLatestPosts,
  findPostDraftBySlug,
  findPostPage,
  findPostSlug,
  findPostsAfter,
  getPostBySlug,
  listPostSlugs,
} from './queries'

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` and `actions.ts` may import for the read port, exporting one value
 * of the port's `NewsAdapter` type and nothing else (lint and the scan hold it to that). No query
 * leaves data/ except as a store's method; search and "top issues" join it in #1877.
 */
export const newsAdapter: NewsAdapter<StoredArchiveBlock> = {
  // Posts a visitor may see
  posts: {
    findPage: findPostPage,
    findAfter: findPostsAfter,
    findLatest: findLatestPosts,
    getBySlug: getPostBySlug,
    findSlug: findPostSlug,
    listSlugs: listPostSlugs,
    countPublished: countPublishedPosts,
  },
  // The editor's preview: the latest draft, behind draft mode in server.ts
  preview: { getBySlug: findPostDraftBySlug },
  toArchiveRequest,
}
