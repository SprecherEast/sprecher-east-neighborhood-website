/*
 * The search page's address. Screens build it here, at the edge, so the core holds no route
 * (decision 0026 §3.2, #1827); reading the query back from the address is the domain's
 * (`parseSearchQuery`).
 */

/** The search page's address for `query`, encoded, or the plain page when there is no query. */
export function toSearchHref(query: string): string {
  const trimmed = query.trim()
  return `/search${trimmed ? `?q=${encodeURIComponent(trimmed)}` : ''}`
}
