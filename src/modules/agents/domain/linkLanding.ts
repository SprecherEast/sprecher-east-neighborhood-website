/**
 * Does a link answer on the page it names (#2042)? The pure half of the server's link check: which
 * page an address names, the verdict for each answer, and which addresses are refused before any
 * network is touched. `scripts/link-check.mjs` (#1852) uses these same rules, in its own words, so
 * a link a person checks with the script is judged as the publisher judges it. Where an address
 * resolves to, and the requests themselves, are the adapter's (`data/links/linkCheck.ts`).
 */

/** The limits of one check: per link, per hop chain, and per item. */
export const LINK_CHECK_LIMITS = {
  /** One link's whole check, every hop included */
  timeoutMs: 10_000,
  /** Redirects followed before the link is refused */
  maxRedirects: 5,
  /** Links asked at once */
  concurrency: 4,
  /** Distinct links checked for one item; the rest are refused, so the item holds */
  linksPerItem: 30,
} as const

/** Why an address was refused without an answer: fixed words, never the address or its page. */
export type LinkRefusal =
  | 'malformed'
  | 'scheme'
  | 'port'
  | 'credentials'
  | 'reserved-name'
  | 'private-address'
  | 'too-many-redirects'
  | 'over-cap'

/** What came back for one link: the last status and where it ended, no answer, or a refusal. */
export type LinkAnswer =
  { status: number; finalUrl: string } | { error: string } | { refused: LinkRefusal }

/**
 * The verdict on one link. Only `lands` lets an item through: `redirected` ended on another page,
 * `check-by-hand` is a site that refuses scripts (a person opens it), `broken` answered outside
 * 2xx, `unreachable` gave no answer, and `refused` was never asked.
 */
export type LinkVerdict =
  'lands' | 'redirected' | 'check-by-hand' | 'broken' | 'unreachable' | 'refused'

/** One checked link, as the check reports it: the address as given, its verdict, and why. */
export type LinkLanding = {
  url: string
  verdict: LinkVerdict
  /** The last status, when one came */
  status?: number
  /** Where the last hop ended, when one answered */
  finalUrl?: string
  /** The error's code or name, never its message, when no answer came */
  error?: string
  /** Why it was refused */
  refused?: LinkRefusal
}

/** What a link check asks a page for: a web page, else anything. */
export const LINK_CHECK_ACCEPT = 'text/html,*/*'

const REFUSES_SCRIPTS = new Set([401, 403, 429])
const REDIRECTS = new Set([301, 302, 303, 307, 308])
const SCHEMES = new Set(['http:', 'https:'])

/**
 * Names no public site: the special-use and local names (RFC 6761, 6762, 8375; `internal` for
 * private networks and cloud metadata), matched as the whole name or its last labels.
 */
const RESERVED_SUFFIXES = ['localhost', 'invalid', 'local', 'internal', 'home.arpa']

/** A host without its www. prefix, which names the same site. */
export const bareHost = (address: string) => new URL(address).hostname.replace(/^www\./, '')

/** The parts of an address that decide which page it is. */
function pageKey(address: string): string {
  const u = new URL(address)
  const path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : u.pathname
  u.searchParams.sort()
  return `${bareHost(address)}${u.port ? `:${u.port}` : ''}${path}?${u.searchParams}`
}

/** True when two addresses name the same page: http and https, www, a final slash, a fragment and query order don't count. */
export function samePage(a: string, b: string): boolean {
  return pageKey(a) === pageKey(b)
}

/** The verdict for the answer one link got. */
export function verdictFor(url: string, answer: LinkAnswer): LinkVerdict {
  if ('refused' in answer) return 'refused'
  if ('error' in answer) return 'unreachable'
  if (REFUSES_SCRIPTS.has(answer.status)) return 'check-by-hand'
  if (answer.status < 200 || answer.status >= 300) return 'broken'
  return samePage(url, answer.finalUrl) ? 'lands' : 'redirected'
}

/** True only for a link that answered on the page it names. */
export const landsOnItsPage = (link: LinkLanding): boolean => link.verdict === 'lands'

/** True for a status that sends the request to a new address. */
export const isRedirect = (status: number): boolean => REDIRECTS.has(status)

function isReservedName(hostname: string): boolean {
  // An IPv6 literal is judged by its address, after the lookup
  if (hostname.startsWith('[')) return false
  const name = hostname.toLowerCase().replace(/\.+$/, '')
  // A name of one label resolves through the server's own search domains, never the public DNS
  if (!name.includes('.')) return true
  return RESERVED_SUFFIXES.some((suffix) => name === suffix || name.endsWith(`.${suffix}`))
}

/**
 * Why this address may not be asked at all, or `null` when it may: only http and https, on their
 * default ports, with no user name or password and no reserved or local name. Where the name
 * resolves is checked by the adapter, at every hop.
 */
export function addressRefusal(address: string): LinkRefusal | null {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return 'malformed'
  }
  if (!SCHEMES.has(url.protocol)) return 'scheme'
  if (url.username || url.password) return 'credentials'
  // The URL parser drops a scheme's default port, so any port left is another one
  if (url.port) return 'port'
  if (isReservedName(url.hostname)) return 'reserved-name'
  return null
}
