import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { LINK_CHECK_LIMITS } from '../../domain/linkLanding'
import {
  type LinkTestServer,
  startLinkTestServer,
  TEST_SITE as SITE,
  testResolve,
} from '../../testing/linkTestServer'
import { nodeLinkCheck } from './linkCheck'

/*
 * The server's link check on the network (#2042), against the tests' own server on 127.0.0.1
 * (`testing/linkTestServer.ts`): what it asks, what it reads and when it stops. What it refuses is
 * `linkCheck.refusals.test.ts`; the verdicts themselves are `domain/linkLanding.test.ts`.
 */

let test: LinkTestServer
beforeAll(async () => (test = await startLinkTestServer()))
afterAll(() => test.close())
beforeEach(() => test.reset())

describe('nodeLinkCheck on the test network', () => {
  it('lands a page that answers 200, asking by its name at the checked address', async () => {
    expect(await test.one(`${SITE}/ok`)).toEqual({
      url: `${SITE}/ok`,
      verdict: 'lands',
      status: 200,
      finalUrl: `${SITE}/ok`,
    })
    expect(test.seen).toEqual([{ path: '/ok', host: 'news.example.org', method: 'GET' }])
  })

  it('never reads the body: a page whose body never ends still answers at once', async () => {
    const started = Date.now()
    const result = await test.one(`${SITE}/endless`, test.network({ timeoutMs: 2_000 }))
    expect(result.verdict).toBe('lands')
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  it('connects only to the address it checked, so the name is never looked up again', async () => {
    const lookups = vi.fn(testResolve)
    expect((await test.one(`${SITE}/ok`, test.network({ resolve: lookups }))).verdict).toBe(
      'lands',
    )
    expect(lookups).toHaveBeenCalledTimes(1)
  })

  it('follows a redirect: the same page lands, another page is redirected', async () => {
    expect(await test.one(`${SITE}/slash`)).toMatchObject({
      verdict: 'lands',
      finalUrl: `${SITE}/slash/`,
    })
    expect(await test.one(`${SITE}/moved`)).toMatchObject({
      verdict: 'redirected',
      status: 200,
      finalUrl: `${SITE}/ok`,
    })
  })

  it(`follows at most ${LINK_CHECK_LIMITS.maxRedirects} redirects`, async () => {
    const max = LINK_CHECK_LIMITS.maxRedirects
    expect((await test.one(`${SITE}/chain?n=${max}`)).verdict).toBe('redirected')
    expect(await test.one(`${SITE}/chain?n=${max + 1}`)).toMatchObject({
      verdict: 'refused',
      refused: 'too-many-redirects',
    })
    test.reset()
    expect((await test.one(`${SITE}/loop`)).refused).toBe('too-many-redirects')
    expect(test.seen).toHaveLength(max + 1)
  })

  it('gives each status its verdict', async () => {
    const verdictOf = async (code: number) =>
      (await test.one(`${SITE}/status?code=${code}`)).verdict
    expect(await verdictOf(204)).toBe('lands')
    expect(await verdictOf(404)).toBe('broken')
    expect(await verdictOf(500)).toBe('broken')
    for (const code of [401, 403, 429]) expect(await verdictOf(code)).toBe('check-by-hand')
    // A redirect with no address to go to is a final answer outside 2xx
    expect(await verdictOf(302)).toBe('broken')
  })

  it('stops a link that does not answer in time', async () => {
    expect(await test.one(`${SITE}/hang`, test.network({ timeoutMs: 150 }))).toEqual({
      url: `${SITE}/hang`,
      verdict: 'unreachable',
      error: 'timeout',
    })
  })

  it('reports a name that does not resolve as unreachable, by its code', async () => {
    expect(await test.one('http://nowhere.example.org/')).toMatchObject({
      verdict: 'unreachable',
      error: 'ENOTFOUND',
    })
  })

  it('never throws: anything unreadable is a result that holds the item', async () => {
    const broken = test.network({
      resolve: () => {
        throw 'not even an error'
      },
    })
    expect(await test.one(`${SITE}/ok`, broken)).toMatchObject({ verdict: 'unreachable' })
    expect(await test.one('not an address')).toMatchObject({
      verdict: 'refused',
      refused: 'malformed',
    })
  })

  it('asks a few at a time, each address once, and refuses links past the cap', async () => {
    const urls = Array.from({ length: 10 }, (_, i) => `${SITE}/slow?i=${i}`)
    const results = await nodeLinkCheck(test.network()).check([...urls, urls[0]])
    expect(results.map((r) => r.verdict)).toEqual(Array(11).fill('lands'))
    expect(test.seen).toHaveLength(10)
    expect(test.load.most).toBe(LINK_CHECK_LIMITS.concurrency)

    const cap = LINK_CHECK_LIMITS.linksPerItem
    const many = Array.from({ length: cap + 2 }, (_, i) => `${SITE}/ok?i=${i}`)
    test.reset()
    const capped = await nodeLinkCheck(test.network()).check(many)
    expect(capped.filter((r) => r.verdict === 'lands')).toHaveLength(cap)
    expect(capped.slice(cap)).toEqual(
      many.slice(cap).map((url) => ({ url, verdict: 'refused', refused: 'over-cap' })),
    )
    expect(test.seen).toHaveLength(cap)
  })
})
