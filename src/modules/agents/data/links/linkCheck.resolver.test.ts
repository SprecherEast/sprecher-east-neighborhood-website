import type { LookupAddress } from 'node:dns'
import { Resolver } from 'node:dns/promises'
import http from 'node:http'

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { startDnsTestServer } from '../../testing/dnsTestServer'
import {
  type LinkTestServer,
  startLinkTestServer,
  TEST_SITE as SITE,
} from '../../testing/linkTestServer'
import { pinnedLookup } from './linkCheck'

/*
 * How the link check finds and reaches an address (#2042): names are resolved by c-ares, asked of
 * the tests' own DNS server (`testing/dnsTestServer.ts`) for both families and cancelled at the
 * deadline, and the request reaches only the addresses checked, through the pinned lookup and
 * never through a shared or proxying agent.
 */

const ZONE = {
  'news.example.org': { 4: ['127.0.0.1'] },
  'v6.example.org': { 4: ['127.0.0.1'], 6: ['fc00::1'] },
  'aaaa-fails.example.org': { 4: ['127.0.0.1'], 6: 'servfail' },
  'slow.example.org': { 4: 'silent', 6: 'silent' },
} as const

let test: LinkTestServer
let dns: Awaited<ReturnType<typeof startDnsTestServer>>
beforeAll(async () => {
  test = await startLinkTestServer()
  dns = await startDnsTestServer(ZONE)
})
afterAll(async () => {
  await test.close()
  await dns.close()
})
beforeEach(() => {
  test.reset()
  dns.asked.length = 0
})

/** The test network with the real resolver, asking the test's DNS server. */
const onDns = (timeoutMs?: number) =>
  test.network({ resolve: undefined, dnsServers: dns.servers, ...(timeoutMs && { timeoutMs }) })

describe('the link check’s resolver', () => {
  it('asks for both families, and a name with no IPv6 record still lands', async () => {
    expect(await test.one(`${SITE}/ok`, onDns())).toMatchObject({ verdict: 'lands', status: 200 })
    expect(dns.asked.sort()).toEqual(['news.example.org 4', 'news.example.org 6'])
  })

  it('refuses a name whose IPv6 record is private, though its IPv4 one is let through', async () => {
    expect(await test.one('http://v6.example.org/ok', onDns())).toMatchObject({
      verdict: 'refused',
      refused: 'private-address',
    })
    expect(test.seen).toEqual([])
  })

  it('reports a name that does not exist, or a family whose lookup failed, by its code', async () => {
    expect(await test.one('http://nowhere.example.org/', onDns())).toMatchObject({
      verdict: 'unreachable',
      error: 'ENOTFOUND',
    })
    expect(await test.one('http://aaaa-fails.example.org/ok', onDns())).toMatchObject({
      verdict: 'unreachable',
      error: 'ESERVFAIL',
    })
    expect(test.seen).toEqual([])
  })

  it('returns at the deadline when the DNS never answers, and cancels the queries', async () => {
    const cancel = vi.spyOn(Resolver.prototype, 'cancel')
    const started = Date.now()
    expect(await test.one('http://slow.example.org/ok', onDns(200))).toEqual({
      url: 'http://slow.example.org/ok',
      verdict: 'unreachable',
      error: 'timeout',
    })
    expect(Date.now() - started).toBeLessThan(1_000)
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it('returns at the deadline when a lookup never settles', async () => {
    const never = test.network({ resolve: () => new Promise(() => {}), timeoutMs: 150 })
    expect(await test.one(`${SITE}/ok`, never)).toMatchObject({ error: 'timeout' })
  })
})

describe('pinnedLookup', () => {
  const checked = [
    { address: '203.0.113.7', family: 4 },
    { address: '2001:db8::7', family: 6 },
  ]
  const ask = (options: object) =>
    new Promise<[Error | null, string | LookupAddress[], number | undefined]>((resolve) =>
      pinnedLookup(checked)('any.example.org', options, (error, address, family) =>
        resolve([error, address, family]),
      ),
    )

  it('gives every checked address when Node asks for all', async () => {
    expect(await ask({ all: true })).toEqual([null, checked, undefined])
  })

  it('gives the first checked address of the family asked for, or of any', async () => {
    expect(await ask({})).toEqual([null, '203.0.113.7', 4])
    expect(await ask({ family: 6 })).toEqual([null, '2001:db8::7', 6])
    expect(await ask({ family: 4 })).toEqual([null, '203.0.113.7', 4])
  })

  it('gives no address when none checked is of that family', async () => {
    const [error] = await new Promise<[NodeJS.ErrnoException | null]>((resolve) =>
      pinnedLookup(checked.slice(0, 1))('any.example.org', { family: 6 }, (e) => resolve([e])),
    )
    expect(error?.code).toBe('ENOTFOUND')
  })

  it('lets Node try each checked address in turn: an IPv6 one that refuses, then IPv4', async () => {
    const both = test.network({
      resolve: async () => [
        { address: '::1', family: 6 },
        { address: '127.0.0.1', family: 4 },
      ],
      reachable: (address) => address === '::1' || address === '127.0.0.1',
    })
    expect(await test.one(`${SITE}/ok`, both)).toMatchObject({ verdict: 'lands', status: 200 })
  })
})

describe('the request’s agent', () => {
  it('never goes through the global agent, where a proxy would be installed', async () => {
    const shared = vi.spyOn(http.globalAgent, 'createConnection')
    expect((await test.one(`${SITE}/ok`)).verdict).toBe('lands')
    expect(shared).not.toHaveBeenCalled()
  })
})
