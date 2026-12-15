import type { ItemId } from '@/platform/lib'

import type { PostSummary } from './types'

/**
 * What an archive block (the home page's "Recent News") asks for, in the use case's words rather
 * than the stored block's (#617): the newest posts, at most `limit` (the use case gives an empty or
 * zero limit its default) and only those in one of `categoryIds` when any are given; or the posts
 * the editor picked, already left out when the reader may not see them.
 */
export type ArchiveRequest =
  | { source: 'latest'; limit: number | null; categoryIds: ItemId[] }
  | { source: 'picked'; posts: PostSummary[] }
