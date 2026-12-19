/*
 * The Web request port (decision 0026 §3.2, item 19, #1899): what a server call reads from the
 * request it answers, and the cookies it sets on the answer. A store that signs a browser in or
 * ties a flow to one takes the port as an argument and imports no framework, so a second store
 * needs no copy of the cookie code and Payload's command line can load it. Web-standard types only.
 * The Next.js adapter is `nextWebRequest` in Platform services
 * (`src/platform/service/next/nextWebRequest.ts`); tests use the cookie jar in
 * `testing/inMemoryWebRequest.ts`; `testing/webRequestContract.ts` holds both to one contract.
 * Pure.
 */

/** A cookie's flags, passed through exactly: nothing here adds a default. */
export type CookieFlags = {
  httpOnly?: boolean
  secure?: boolean
  sameSite?: 'lax' | 'strict' | 'none'
  path?: string
  domain?: string
  /** Seconds from now; 0 expires the cookie at once. */
  maxAge?: number
  expires?: Date
}

/** Where a cookie lives: the scope a cookie is cleared by must be the one it was set with. */
export type CookieScope = Pick<CookieFlags, 'domain' | 'path' | 'secure'>

/** The request's cookies, and the ones its answer sets. */
export type WebCookies = {
  /** The value the request sent, or the one this answer set since; undefined when there is none. */
  get(name: string): Promise<string | undefined>
  /** Sets the cookie on the answer with this value and exactly these flags. */
  set(name: string, value: string, flags: CookieFlags): Promise<void>
  /** Expires the cookie on the answer: an empty value with an expiry in the past, in `scope`. */
  clear(name: string, scope: CookieScope): Promise<void>
}

/** The port: the request a server call answers. */
export type WebRequest = {
  /** The headers the request sent (who it comes from, its origin, its credentials), read-only. */
  headers(): Promise<Headers>
  cookies: WebCookies
}
