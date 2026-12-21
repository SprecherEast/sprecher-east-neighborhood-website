import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

import { nodeLinkCheck, type TestNetwork } from '../data/links/linkCheck'
import type { LinkLanding } from '../domain/linkLanding'

/**
 * A web server of the link check's tests' own on 127.0.0.1 (#2042), and the test network that
 * reaches it: a lookup that answers public-looking names, the server's address let through and its
 * port. 127.0.0.1 is an address the check must never ask, so only a `TestNetwork` reaches it, and
 * the check honours that only under the test runner. Each request is recorded in `seen`.
 */

type Seen = { path: string; host: string | undefined; method: string | undefined }
type Route = (req: IncomingMessage, res: ServerResponse, query: URLSearchParams) => void

/** Public-looking names the test's lookup answers; Node's own DNS knows none of them. */
export const TEST_NAMES: Readonly<Record<string, readonly string[]>> = {
  'news.example.org': ['127.0.0.1'],
  'loopback.example.org': ['127.0.0.2'],
  'v6-loopback.example.org': ['::1'],
  'private.example.org': ['10.1.2.3'],
  'metadata.example.org': ['169.254.169.254'],
  'ula.example.org': ['fc00::1'],
  'mapped.example.org': ['::ffff:127.0.0.1'],
  'mixed.example.org': ['127.0.0.1', '10.0.0.1'],
}

/** The test's lookup: the addresses `TEST_NAMES` gives, and `ENOTFOUND` for any other name. */
export const testResolve = async (hostname: string) => {
  const answers = TEST_NAMES[hostname]
  if (!answers) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' })
  return answers.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))
}

/** The address the test server's name answers, and the only one let through. */
export const TEST_SITE = 'http://news.example.org'

/** Starts the server; `close` stops it. */
export async function startLinkTestServer() {
  const seen: Seen[] = []
  const load = { inFlight: 0, most: 0 }
  const routes: Record<string, Route> = {
    '/ok': (_req, res) => res.end('fine'),
    '/endless': (_req, res) => {
      // Headers and a first chunk, then a body that never ends: a check that read it would hang
      res.writeHead(200, { 'content-type': 'text/html' })
      res.write('<html>')
      const drip = setInterval(() => res.write('.'), 20)
      res.on('close', () => clearInterval(drip))
    },
    '/moved': (_req, res) => res.writeHead(301, { location: '/ok' }).end(),
    '/slash': (_req, res) => res.writeHead(308, { location: '/slash/' }).end(),
    '/slash/': (_req, res) => res.end('fine'),
    '/loop': (_req, res) => res.writeHead(302, { location: '/loop' }).end(),
    '/chain': (_req, res, query) => {
      const left = Number(query.get('n'))
      if (left > 0) res.writeHead(302, { location: `/chain?n=${left - 1}` }).end()
      else res.end('end of the chain')
    },
    '/to': (_req, res, query) => res.writeHead(302, { location: query.get('u') ?? '/' }).end(),
    '/status': (_req, res, query) => res.writeHead(Number(query.get('code'))).end(),
    '/hang': () => {},
    '/slow': (_req, res) => {
      load.inFlight += 1
      load.most = Math.max(load.most, load.inFlight)
      setTimeout(() => {
        load.inFlight -= 1
        res.end('fine')
      }, 60)
    },
  }
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://test')
    seen.push({ path: url.pathname, host: req.headers.host, method: req.method })
    const route = routes[url.pathname] ?? ((_req, r) => r.writeHead(404).end())
    route(req, res, url.searchParams)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  /** The test's network: its lookup, and its own server let through. */
  const network = (more: Partial<TestNetwork> = {}): TestNetwork => ({
    resolve: testResolve,
    reachable: (address) => address === '127.0.0.1',
    port,
    ...more,
  })

  return {
    seen,
    load,
    network,
    /** One address checked on the test network, or on `net` when given. */
    one: async (url: string, net: TestNetwork = network()): Promise<LinkLanding> =>
      (await nodeLinkCheck(net).check([url]))[0],
    /** Forgets what was seen. */
    reset() {
      seen.length = 0
      load.most = 0
    },
    async close() {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

export type LinkTestServer = Awaited<ReturnType<typeof startLinkTestServer>>
