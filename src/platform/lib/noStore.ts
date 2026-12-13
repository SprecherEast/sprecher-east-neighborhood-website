/**
 * Sent with an answer no browser, proxy or CDN may keep (RFC 9111 §5.2.2.5): a build id the client
 * polls, the off-site backup's health, an OAuth token answer. The one definition (#1577).
 */
export const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const
