import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  type LinkTestServer,
  startLinkTestServer,
  TEST_NAMES,
  TEST_SITE as SITE,
  testResolve,
} from '../../testing/linkTestServer'
import { nodeLinkCheck } from './linkCheck'

/*
 * The link check never reaches the server's own network (#2042): every loopback, private,
 * link-local, metadata and unique-local address, in each of its spellings, and every name that
 * resolves to one, is refused with no test network at all, by a lookup alone, and through a
 * redirect from the tests' own server (`testing/linkTestServer.ts`), before it is asked.
 */

let test: LinkTestServer
beforeAll(async () => (test = await startLinkTestServer()))
afterAll(() => test.close())
beforeEach(() => test.reset())

const PRIVATE_LITERALS = [
  'http://127.0.0.1/',
  'http://127.8.9.10/',
  'http://2130706433/',
  'http://0x7f.1/',
  'http://0.0.0.0/',
  'http://10.0.0.1/',
  'http://172.16.5.4/',
  'http://192.168.1.1/',
  'http://100.64.0.1/',
  'http://169.254.169.254/latest/meta-data/',
  'http://224.0.0.1/',
  'http://255.255.255.255/',
  'http://[::1]/',
  'http://[::]/',
  'http://[fc00::1]/',
  'http://[fd12:3456::1]/',
  'http://[fe80::1]/',
  'http://[ff02::1]/',
  'http://[::ffff:127.0.0.1]/',
  'http://[::ffff:a9fe:a9fe]/',
  'http://[64:ff9b::a00:1]/',
  'http://[2002:7f00:1::]/',
]

describe('nodeLinkCheck refuses the server’s own network', () => {
  it('refuses every private, loopback, link-local and metadata address with no test network', async () => {
    const results = await nodeLinkCheck().check(PRIVATE_LITERALS)
    expect(results.map((r) => [r.url, r.verdict, r.refused])).toEqual(
      PRIVATE_LITERALS.map((url) => [url, 'refused', 'private-address']),
    )
  })

  it('refuses a name that resolves to one, or to one among public ones', async () => {
    const lookupOnly = test.network({ reachable: () => false })
    for (const name of Object.keys(TEST_NAMES)) {
      expect(await test.one(`http://${name}/ok`, lookupOnly)).toMatchObject({
        verdict: 'refused',
        refused: 'private-address',
      })
    }
    // With the test server let through, a name that also resolves to another is still refused
    expect((await test.one('http://mixed.example.org/ok')).refused).toBe('private-address')
    expect(test.seen).toEqual([])
  })

  it('refuses each through a redirect, before asking it', async () => {
    const targets = {
      'http://10.0.0.1/': 'private-address',
      'http://[::1]/': 'private-address',
      'http://169.254.169.254/latest/meta-data/': 'private-address',
      'http://[fc00::1]/': 'private-address',
      'http://127.0.0.2/': 'private-address',
      'http://metadata.example.org/': 'private-address',
      'http://ula.example.org/': 'private-address',
      'http://mixed.example.org/': 'private-address',
      'http://localhost/': 'reserved-name',
      'http://metadata.google.internal/': 'reserved-name',
      'http://news.example.org:8080/': 'port',
      'http://user:secret@news.example.org/ok': 'credentials',
      'file:///etc/passwd': 'scheme',
    }
    for (const [target, reason] of Object.entries(targets)) {
      test.reset()
      const result = await test.one(`${SITE}/to?u=${encodeURIComponent(target)}`)
      expect([target, result.verdict, result.refused]).toEqual([target, 'refused', reason])
      expect(test.seen.map((s) => s.path)).toEqual(['/to'])
    }
  })

  it('refuses another scheme or port, credentials and reserved names before any lookup', async () => {
    const lookups = vi.fn(testResolve)
    const results = await nodeLinkCheck(test.network({ resolve: lookups })).check([
      'ftp://news.example.org/',
      'https://news.example.org:8443/',
      'https://me:pw@news.example.org/',
      'http://localhost/',
      'http://printer.local/',
      'http://site.invalid/',
      'http://intranet/',
    ])
    expect(results.map((r) => r.refused)).toEqual([
      'scheme',
      'port',
      'credentials',
      'reserved-name',
      'reserved-name',
      'reserved-name',
      'reserved-name',
    ])
    expect(lookups).not.toHaveBeenCalled()
  })

  it.each([
    ['VITEST', ''],
    ['NODE_ENV', 'production'],
  ])('ignores the test network outside the test runner (%s=%j)', async (name, value) => {
    vi.stubEnv(name, value)
    const everything = test.network({ reachable: () => true })
    expect(await test.one('http://127.0.0.1/ok', everything)).toMatchObject({
      verdict: 'refused',
      refused: 'private-address',
    })
    expect(test.seen).toEqual([])
  })
})
