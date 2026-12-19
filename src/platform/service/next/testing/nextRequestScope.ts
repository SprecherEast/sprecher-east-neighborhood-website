// Next's own server start-up step: it puts Node's AsyncLocalStorage where Next's request scope
// looks for it. First, so the scope's stores below are real ones and not Next's stand-in
import 'next/dist/server/node-environment-baseline'

import type { WorkStore } from 'next/dist/server/app-render/work-async-storage.external'
import { workAsyncStorage } from 'next/dist/server/app-render/work-async-storage.external'
import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external'
import { createRequestStore } from 'next/dist/server/async-storage/request-store'
import type { ImplicitTags } from 'next/dist/server/lib/implicit-tags'

import type { SetCookie } from '@/platform/lib/testing/inMemoryWebRequest'
import type { SentRequest } from '@/platform/lib/testing/webRequestContract'

/** What the server did with the request: the call's own answer and the `Set-Cookie` it sent. */
export type Answered<T> = { result: T; setCookie: string[] }

/**
 * Runs `call` as Next.js runs a server action or a route handler: inside a real request scope, in
 * the phase where cookies may be set, so `headers()` and `cookies()` from `next/headers` are
 * Next's own, here and in any package that calls them (Payload's Next.js helpers too). Gives the
 * call's answer and the `Set-Cookie` headers Next would send, one per cookie, as Next writes them.
 * Test-only: Next exports no public way to open a request scope, so this reads its internals.
 */
export async function inNextRequest<T>(
  sent: SentRequest,
  call: () => Promise<T>,
): Promise<Answered<T>> {
  const headers = new Headers(sent.headers)
  const cookies = Object.entries(sent.cookies ?? {})
  if (cookies.length > 0) headers.set('cookie', cookies.map(([n, v]) => `${n}=${v}`).join('; '))
  // Next calls this with every cookie the answer changed so far; the last call holds them all
  let setCookie: string[] = []
  const requestStore = createRequestStore({
    phase: 'action',
    headers,
    onUpdateCookies: (written) => {
      setCookie = written
    },
    url: { pathname: '/test' },
    rootParams: {},
    implicitTags: { tags: [], expirationsByCacheKind: new Map() } as unknown as ImplicitTags,
    resumeDataCache: null,
    previewProps: undefined,
    isHmrRefresh: false,
    serverComponentsHmrCache: undefined,
    hmrRefreshHash: undefined,
    stagedFallbackParams: null,
  })
  // The page's work: only its route, which Next names in its own errors
  const workStore = { route: '/test', page: '/test' } as unknown as WorkStore
  const result = await workAsyncStorage.run(workStore, () =>
    workUnitAsyncStorage.run(requestStore, call),
  )
  return { result, setCookie }
}

/**
 * One `Set-Cookie` header read back exactly, flags and all: an empty value and `Max-Age=0` too,
 * which Next's own parser drops. An attribute it doesn't know fails the test.
 */
export function readSetCookie(line: string): SetCookie {
  const [pair = '', ...attributes] = line.split('; ')
  const at = pair.indexOf('=')
  const cookie: SetCookie = {
    name: pair.slice(0, at),
    value: decodeURIComponent(pair.slice(at + 1)),
  }
  for (const attribute of attributes) {
    const [key = '', value = ''] = attribute.split('=')
    const name = key.toLowerCase()
    if (name === 'path') cookie.path = value
    else if (name === 'domain') cookie.domain = value
    else if (name === 'expires') cookie.expires = new Date(value)
    else if (name === 'max-age') cookie.maxAge = Number(value)
    else if (name === 'httponly') cookie.httpOnly = true
    else if (name === 'secure') cookie.secure = true
    else if (name === 'samesite') cookie.sameSite = value.toLowerCase() as SetCookie['sameSite']
    else throw new Error(`An attribute the test does not read: ${attribute}`)
  }
  return cookie
}
