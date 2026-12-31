// Spaces around a query don't change the results, and a query of only spaces is no query.

/** The search query from the address (`?q=`): the first one if repeated, trimmed; '' for none. */
export function parseSearchQuery(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? ''
}

/** How many results the search page shows: the first ones only, with no paging yet (#841). */
export const SEARCH_RESULTS_LIMIT = 12
