import { lookup as dnsLookup } from 'node:dns/promises'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP, type LookupFunction } from 'node:net'

import {
  addressRefusal,
  isRedirect,
  LINK_CHECK_LIMITS,
  verdictFor,
  type LinkAnswer,
  type LinkLanding,
} from '../../domain/linkLanding'
import type { LinkCheck } from '../../domain/ports'
import { isPublicAddress } from './publicAddress'

/*
 * The link check on Node's own network modules (#2042), so the publisher can ask each link in a
 * draft now without letting an address an agent wrote reach the server's own network (SSRF).
 * Every hop: the address's rules (`addressRefusal`), then every address its name resolves to must
 * be public (`isPublicAddress`), then the request goes to the address just checked, through a
 * pinned lookup, so a second DNS answer can't swap it (DNS rebinding). Redirects are followed by
 * hand, each one checked the same way. One GET per hop whose body is never read: the stream is
 * destroyed once the status and headers are in. No `server-only` guard: the publisher's job loads
 * it through the Payload config, which the Payload command line loads outside Next.js.
 */

const REQUEST_HEADERS = {
  'user-agent': 'Mozilla/5.0 (compatible; Sprecher East link check)',
  accept: 'text/html,*/*',
}

type Resolved = { address: string; family: number }

/**
 * The test's own network: a lookup in place of the DNS, the address of its own server let through,
 * the port that server listens on, and a shorter timeout. Honoured only under the test runner, so
 * no production caller can widen what the check may reach.
 */
export type TestNetwork = {
  resolve?: (hostname: string) => Promise<Resolved[]>
  reachable?: (address: string) => boolean
  port?: number
  timeoutMs?: number
}

type Network = {
  resolve: (hostname: string) => Promise<Resolved[]>
  allows: (address: string) => boolean
  port: (url: URL) => number
  timeoutMs: number
}

function networkFor(given: TestNetwork | undefined): Network {
  const test = process.env.VITEST ? given : undefined
  return {
    resolve: test?.resolve ?? ((hostname) => dnsLookup(hostname, { all: true })),
    allows: (address) => isPublicAddress(address) || test?.reachable?.(address) === true,
    port: (url) => test?.port ?? (url.protocol === 'https:' ? 443 : 80),
    timeoutMs: test?.timeoutMs ?? LINK_CHECK_LIMITS.timeoutMs,
  }
}

/** An error's code or name, never its message, which can carry the address. */
function codeOf(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const { code, name } = error as { code?: unknown; name?: unknown }
    if (typeof code === 'string') return code
    if (typeof name === 'string') return name
  }
  return 'error'
}

/** `work`, or the deadline's reason once it passes first. */
function beforeDeadline<T>(work: () => Promise<T>, deadline: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (deadline.aborted) return reject(deadline.reason)
    const stop = () => reject(deadline.reason)
    deadline.addEventListener('abort', stop, { once: true })
    Promise.resolve()
      .then(work)
      .then(resolve, reject)
      .finally(() => deadline.removeEventListener('abort', stop))
  })
}

/** The address to connect to, or `null` when any address the name resolves to is not allowed. */
async function checkedAddress(url: URL, net: Network, deadline: AbortSignal) {
  const host = url.hostname.replace(/^\[(.*)\]$/, '$1')
  const family = isIP(host)
  const addresses = family
    ? [{ address: host, family }]
    : await beforeDeadline(() => net.resolve(host), deadline)
  if (addresses.length === 0) throw Object.assign(new Error('no address'), { code: 'ENODATA' })
  return addresses.every(({ address }) => net.allows(address)) ? addresses[0] : null
}

/** One GET to the checked address: its status and where it redirects, the body left unread. */
function ask(url: URL, to: Resolved, port: number, deadline: AbortSignal) {
  return new Promise<{ status: number; location?: string }>((resolve, reject) => {
    // Pinned: the connection goes to the address just checked, whatever the DNS says now
    const lookup = ((_hostname, options, callback) => {
      if (options.all) callback(null, [to])
      else callback(null, to.address, to.family)
    }) as LookupFunction
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const headers = { ...REQUEST_HEADERS, host: url.host }
    const request = send(
      url,
      { method: 'GET', headers, lookup, port, signal: deadline, agent: false },
      (response) => {
        const status = response.statusCode ?? 0
        const { location } = response.headers
        response.destroy()
        resolve({ status, location })
      },
    )
    request.on('error', reject)
    request.end()
  })
}

/** Where a redirect points, read against the page that sent it; an unreadable one stays as given. */
function nextAddress(location: string, from: URL): string {
  try {
    return new URL(location, from).href
  } catch {
    return location
  }
}

/** One link, every hop checked, within its deadline; never throws. */
async function follow(address: string, net: Network): Promise<LinkAnswer> {
  const deadline = AbortSignal.timeout(net.timeoutMs)
  let current = address
  try {
    for (let redirects = 0; ; redirects += 1) {
      const refused = addressRefusal(current)
      if (refused) return { refused }
      const url = new URL(current)
      const to = await checkedAddress(url, net, deadline)
      if (!to) return { refused: 'private-address' }
      const { status, location } = await ask(url, to, net.port(url), deadline)
      if (!isRedirect(status) || location === undefined) return { status, finalUrl: url.href }
      if (redirects === LINK_CHECK_LIMITS.maxRedirects) return { refused: 'too-many-redirects' }
      current = nextAddress(location, url)
    }
  } catch (error) {
    return { error: deadline.aborted ? 'timeout' : codeOf(error) }
  }
}

/**
 * The link check on Node's network. Each distinct address is asked once, a few at a time; past the
 * cap per item the rest are refused, so the item holds. `testNetwork` is for this module's tests.
 */
export function nodeLinkCheck(testNetwork?: TestNetwork): LinkCheck {
  const net = networkFor(testNetwork)
  return {
    async check(urls) {
      const distinct = [...new Set(urls)]
      const answers = new Map<string, LinkAnswer>(
        distinct.slice(LINK_CHECK_LIMITS.linksPerItem).map((url) => [url, { refused: 'over-cap' }]),
      )
      const queue = distinct.slice(0, LINK_CHECK_LIMITS.linksPerItem)
      const worker = async () => {
        for (let url = queue.shift(); url !== undefined; url = queue.shift())
          answers.set(url, await follow(url, net))
      }
      const workers = Math.min(LINK_CHECK_LIMITS.concurrency, queue.length)
      await Promise.all(Array.from({ length: workers }, worker))
      return urls.map((url): LinkLanding => {
        const answer = answers.get(url) ?? { error: 'error' }
        return { url, verdict: verdictFor(url, answer), ...answer }
      })
    },
  }
}
