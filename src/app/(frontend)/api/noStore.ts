/** The header the API's status routes answer with, so no browser or cache keeps an old answer. */
export const NO_STORE_HEADERS = { 'Cache-Control': 'no-cache, no-store, must-revalidate' } as const
