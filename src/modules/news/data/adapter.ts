import 'server-only'

import type { NewsAdapter } from '../domain/ports'
import {
  toArchiveRequest,
  toTopIssuesBlockProps,
  type StoredArchiveBlock,
  type StoredTopIssuesBlock,
} from './mappers'
import {
  countPublishedPosts,
  findLatestPosts,
  findPostDraftBySlug,
  findPostPage,
  findPostSlug,
  findPostsAfter,
  findSearchResults,
  getPostBySlug,
  listPostSlugs,
} from './queries'

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` and `actions.ts` may import, exporting one value of the port's
 * `NewsAdapter` type and nothing else (lint and the scan hold it to that). No query leaves data/
 * except as a store's method, and no mapper except as a block's translator.
 */
export const newsAdapter: NewsAdapter<StoredArchiveBlock, StoredTopIssuesBlock> = {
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
  // The search plugin's index of posts and events
  search: { find: findSearchResults },
  toArchiveRequest,
  toTopIssues: toTopIssuesBlockProps,
}
