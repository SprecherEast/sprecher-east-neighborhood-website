import { OAUTH_PATHS } from './constants'
import type { SiteAddresses } from './types'

/**
 * This site's origin without trailing slashes: the one spelling of the issuer (RFC 8414), the `iss`
 * on every redirect back (RFC 9207) and the base of every address here. A client compares them,
 * so they must never differ.
 */
export const siteOrigin = (origin: string): string => origin.replace(/\/+$/, '')

/**
 * The protected resource (RFC 9728) and the audience of every token (RFC 8707): the MCP address,
 * which clients must spell exactly as the metadata does. A token for any other address, or a
 * client that asks for one, is refused.
 */
export const mcpResource = (origin: string): string => `${siteOrigin(origin)}${OAUTH_PATHS.mcp}`

/**
 * This site's origin and the MCP address, from the configured server address: the one place both
 * are derived, so the pages that check a request's `resource` and the approval that binds a code
 * to it always agree on the audience.
 */
export const siteAddressesOf = (serverUrl: string): SiteAddresses => {
  const origin = siteOrigin(serverUrl)
  return { origin, resource: mcpResource(origin) }
}

export function resourceMatches(candidate: string | null | undefined, expected: string): boolean {
  return expected !== '' && candidate === expected
}
