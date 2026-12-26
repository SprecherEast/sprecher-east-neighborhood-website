import type { SearchIndex } from '../domain/ports'
import { SEARCH_RESULTS_LIMIT } from '../domain/search'
import type { PostSummary } from '../domain/types'

/**
 * The search page's results: the first entries (posts and events) matching `query`, every entry
 * for an empty one, at most `SEARCH_RESULTS_LIMIT` (no paging yet, #841).
 */
export function findSearchResults(index: SearchIndex, query: string): Promise<PostSummary[]> {
  return index.find(query, SEARCH_RESULTS_LIMIT)
}
