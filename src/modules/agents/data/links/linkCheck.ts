import 'server-only'

import { Resolver } from 'node:dns/promises'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP, type LookupFunction } from 'node:net'

import {
  addressRefusal,
  isRedirect,
  LINK_CHECK_ACCEPT,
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
 * be public (`isPublicAddress`), then the request goes to the addresses just checked, through a
 * pinned lookup, so a second DNS answer can't swap them (DNS rebinding). Names are resolved by
 * c-ares (`Resolver`), which is cancelled at the deadline, never by `dns.lookup`, whose calls sit
 * in libuv's thread pool until the system resolver gives up: a slow DNS server would fill that pool
 * and stall the app's file reads, crypto and compression, since Payload's jobs run in its process.
 * Redirects are followed by hand, each one checked the same way. One GET per hop whose body is
 * never read: the stream is destroyed once the status and headers are in. No `server-only` guard:
 * the publisher's job loads it through the Payload config, which the Payload command line loads
 * outside Next.js.
 */

const REQUEST_HEADERS = {
  'user-agent': 'Mozilla/5.0 (compatible; Sprecher East link check)',
  accept: LINK_CHECK_ACCEPT,
}

/** One DNS query's wait and tries; the link's own deadline cuts it shorter. */
const DNS_QUERY = { timeout: 2_000, tries: 2 }

/** The answers that mean a name has no address of that family, not that the lookup failed. */
const NO_RECORDS = new Set(['ENODATA', 'ENOTFOUND'])

type Resolved = { address: string; family: number }

/**
 * The test's own network: a lookup in place of the DNS, or its own DNS servers for the real
 * resolver, the address of its own server let through, the port that server listens on, and a
 * shorter timeout. Honoured only under the test runner, so no production caller can widen what the
 * check may reach.
 */
export type TestNetwork = {
  resolve?: (hostname: string) => Promise<Resolved[]>
  dnsServers?: string[]
  reachable?: (address: string) => boolean
  port?: number
  timeoutMs?: number
}

type Network = {
  resolve: (hostname: string, deadline: AbortSignal) => Promise<Resolved[]>
  allows: (address: string) => boolean
  port: (url: URL) => number
  timeoutMs: number
}

/** Under the test runner only: both of its marks, so one stray variable doesn't open the hook. */
const underTest = () => process.env.NODE_ENV === 'test' && Boolean(process.env.VITEST)

function networkFor(given: TestNetwork | undefined): Network {
  const test = underTest() ? given : undefined
  return {
    resolve:
      test?.resolve ?? ((hostname, deadline) => resolveName(hostname, deadline, test?.dnsServers)),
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

/** A family's addresses, none when the name has no record of it, or the lookup's own error. */
function familyAddresses(answer: PromiseSettledResult<string[]>, family: number): Resolved[] {
  if (answer.status === 'fulfilled') return answer.value.map((address) => ({ address, family }))
  if (NO_RECORDS.has(codeOf(answer.reason))) return []
  throw answer.reason
}

/**
 * Every address a name has, A and AAAA, asked of the DNS through c-ares: none in one family is
 * fine when the other answers. The queries are cancelled when the deadline passes.
 */
async function resolveName(hostname: string, deadline: AbortSignal, servers?: string[]) {
  const resolver = new Resolver(DNS_QUERY)
  if (servers) resolver.setServers(servers)
  const cancel = () => resolver.cancel()
  deadline.addEventListener('abort', cancel, { once: true })
  try {
    const [v4, v6] = await Promise.allSettled([
      resolver.resolve4(hostname),
      resolver.resolve6(hostname),
    ])
    const addresses = [...familyAddresses(v4, 4), ...familyAddresses(v6, 6)]
    // Neither family has a record: the IPv4 answer says why (ENOTFOUND for an unknown name)
    if (addresses.length === 0 && v4.status === 'rejected') throw v4.reason
    return addresses
  } finally {
    deadline.removeEventListener('abort', cancel)
  }
}

/**
 * The lookup a request uses: only the addresses just checked, whatever the DNS says now. Every one
 * when Node asks for all (it tries them in turn, `autoSelectFamily`), else the first of the family
 * it asks for.
 */
export function pinnedLookup(checked: readonly Resolved[]): LookupFunction {
  return ((_hostname, options, callback) => {
    if (options.all) return callback(null, [...checked])
    const match = checked.find(({ family }) => !options.family || family === options.family)
    if (!match) return callback(Object.assign(new Error('no address'), { code: 'ENOTFOUND' }), '')
    callback(null, match.address, match.family)
  }) as LookupFunction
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

/** The addresses to connect to, or `null` when any address the name resolves to is not allowed. */
async function checkedAddresses(url: URL, net: Network, deadline: AbortSignal) {
  const host = url.hostname.replace(/^\[(.*)\]$/, '$1')
  const family = isIP(host)
  const addresses = family
    ? [{ address: host, family }]
    : await beforeDeadline(() => net.resolve(host, deadline), deadline)
  if (addresses.length === 0) throw Object.assign(new Error('no address'), { code: 'ENODATA' })
  return addresses.every(({ address }) => net.allows(address)) ? addresses : null
}

/** One GET to the checked addresses: its status and where it redirects, the body left unread. */
function ask(url: URL, to: readonly Resolved[], port: number, deadline: AbortSignal) {
  return new Promise<{ status: number; location?: string }>((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const headers = { ...REQUEST_HEADERS, host: url.host }
    const lookup = pinnedLookup(to)
    const request = send(
      url,
      // `agent: false`: a fresh agent for this one request, never the global one, so no pooled
      // socket and no proxy (HTTP_PROXY or HTTPS_PROXY with NODE_USE_ENV_PROXY, or an agent a
      // library installs) can carry the request around the pinned lookup to another address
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
      const to = await checkedAddresses(url, net, deadline)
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
