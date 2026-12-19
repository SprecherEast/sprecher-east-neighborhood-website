import { describe, expect, it } from 'vitest'

import type { WebRequest } from '../webRequest'
import type { SetCookie } from './inMemoryWebRequest'

/*
 * The Web request port's contract (decision 0026 §3.2, item 19, #1899): one suite, run against
 * the Next.js adapter inside a real Next.js request scope and against the cookie jar tests use, so
 * the jar behaves as Next does on what the port promises: the headers come as the request sent
 * them, a cookie keeps exactly the flags it was set with, and a cleared cookie expires in the
 * scope it was set in. No case names the request it runs on. Runners:
 * `inMemoryWebRequest.test.ts` (the jar) and `src/platform/service/next/nextWebRequest.test.ts`.
 */

/** What a request sent: its headers, and the cookies it carried, by name. */
export type SentRequest = { headers?: Record<string, string>; cookies?: Record<string, string> }

/** A request under test: `answer` runs `call` for one request and gives what its answer set. */
export type WebRequestHarness = {
  answer<T>(
    sent: SentRequest,
    call: (web: WebRequest) => Promise<T>,
  ): Promise<{ result: T; setCookies: SetCookie[] }>
}

/** A cookie that lives only in our own pages, as a sign-in's checks do. */
const FLOW = { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 600 } as const

/** A cookie with a domain and a fixed end, as the auth cookie is set (whole seconds, as sent). */
const AUTH = {
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
  domain: 'example.test',
  expires: new Date('2030-01-02T03:04:05.000Z'),
} as const

export function describeWebRequestContract(
  name: string,
  harness: () => Promise<WebRequestHarness>,
) {
  describe(`the Web request port: ${name}`, () => {
    const cookieNamed = (cookies: SetCookie[], wanted: string) => {
      const found = cookies.filter((cookie) => cookie.name === wanted)
      expect(found, `one Set-Cookie for ${wanted}`).toHaveLength(1)
      return found[0] as SetCookie
    }

    it('gives the headers exactly as the request sent them', async () => {
      const sent = {
        origin: 'https://example.test',
        'user-agent': 'Neighbor/1.0',
        'x-forwarded-for': '203.0.113.9, 10.0.0.1',
        authorization: 'JWT abc',
      }
      const { result } = await (
        await harness()
      ).answer({ headers: sent }, async (web) => {
        const headers = await web.headers()
        return Object.fromEntries(Object.keys(sent).map((key) => [key, headers.get(key)]))
      })
      expect(result).toEqual(sent)
    })

    it('reads a cookie the request sent, and nothing for one it did not', async () => {
      const { result } = await (
        await harness()
      ).answer({ cookies: { 'payload-token': 't1' } }, async (web) => [
        await web.cookies.get('payload-token'),
        await web.cookies.get('other'),
      ])
      expect(result).toEqual(['t1', undefined])
    })

    it('sets a cookie on the answer with its value and exactly the flags it was given', async () => {
      const { setCookies } = await (
        await harness()
      ).answer({}, async (web) => {
        await web.cookies.set('flow', 'signed-1', FLOW)
        await web.cookies.set('payload-token', 'jwt-1', { ...AUTH, secure: false })
      })
      expect(cookieNamed(setCookies, 'flow')).toMatchObject({ value: 'signed-1', ...FLOW })
      const auth = cookieNamed(setCookies, 'payload-token')
      const { expires, ...scope } = AUTH
      expect(auth).toMatchObject({ value: 'jwt-1', ...scope })
      expect(auth.expires?.getTime()).toBe(expires.getTime())
      expect(Boolean(auth.secure)).toBe(false)
    })

    it('reads back a cookie the answer set, within the same request', async () => {
      const { result } = await (
        await harness()
      ).answer({ cookies: { flow: 'old' } }, async (web) => {
        await web.cookies.set('flow', 'new', FLOW)
        return web.cookies.get('flow')
      })
      expect(result).toBe('new')
    })

    it('sends a cookie set with no time left as one that expires at once', async () => {
      const { setCookies } = await (
        await harness()
      ).answer({ cookies: { flow: 'v' } }, (web) =>
        web.cookies.set('flow', '', { ...FLOW, maxAge: 0 }),
      )
      expect(cookieNamed(setCookies, 'flow')).toMatchObject({ value: '', ...FLOW, maxAge: 0 })
    })

    it('clears a cookie in the scope given: an empty value that has already expired', async () => {
      const scope = { domain: 'example.test', path: '/', secure: true }
      const { result, setCookies } = await (
        await harness()
      ).answer({ cookies: { 'payload-token': 't1' } }, async (web) => {
        await web.cookies.clear('payload-token', scope)
        return web.cookies.get('payload-token')
      })
      const cleared = cookieNamed(setCookies, 'payload-token')
      expect(cleared).toMatchObject({ value: '', ...scope })
      expect(cleared.expires?.getTime()).toBeLessThanOrEqual(Date.now())
      // Nothing left to read: no value, or an empty one
      expect(result ?? '').toBe('')
    })

    it('keeps each request to its own cookies', async () => {
      const requests = await harness()
      await requests.answer({}, (web) => web.cookies.set('flow', 'first', FLOW))
      const { result, setCookies } = await requests.answer({}, (web) => web.cookies.get('flow'))
      expect(result).toBeUndefined()
      expect(setCookies).toEqual([])
    })
  })
}
