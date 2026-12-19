import type { CookieFlags, WebRequest } from '../webRequest'

/** A cookie as an answer set it: its name, its value and the flags it was set with. */
export type SetCookie = { name: string; value: string } & CookieFlags

/**
 * The web request port for tests: one browser and the requests it sends, a call at a time. Each
 * call sees the headers the test gives (`sent`), and the cookies the browser holds (`jar`); a
 * cookie an answer sets goes into the jar, with its flags, and one set to expire, or cleared,
 * leaves it, as a browser keeps them. `answered` lists every cookie set or cleared, in order.
 */
export type InMemoryWebRequest = WebRequest & {
  /** The headers each request sends; a test sets them, as a browser would. */
  sent: Headers
  /** The cookies the browser holds, by name. */
  readonly jar: Map<string, SetCookie>
  /** Every cookie an answer set or cleared, in order. */
  readonly answered: SetCookie[]
  /** A fresh browser: no headers sent, no cookies held, nothing answered. */
  reset(): void
}

/** Whether a cookie set with these flags is already gone, as a browser judges it. */
const expired = ({ maxAge, expires }: CookieFlags, now: number) =>
  (maxAge !== undefined && maxAge <= 0) || (expires !== undefined && expires.getTime() <= now)

/** A browser that holds no cookie yet and sends `sent`. */
export function inMemoryWebRequest(sent: HeadersInit = {}): InMemoryWebRequest {
  const jar = new Map<string, SetCookie>()
  const answered: SetCookie[] = []
  const answer = (cookie: SetCookie) => {
    answered.push(cookie)
    if (expired(cookie, Date.now())) jar.delete(cookie.name)
    else jar.set(cookie.name, cookie)
  }
  const web: InMemoryWebRequest = {
    sent: new Headers(sent),
    jar,
    answered,
    // A copy: a request's headers are read-only, so the caller can't change what the next sends
    headers: async () => new Headers(web.sent),
    cookies: {
      get: async (name) => jar.get(name)?.value,
      set: async (name, value, flags) => answer({ ...flags, name, value }),
      clear: async (name, scope) => answer({ ...scope, name, value: '', expires: new Date(0) }),
    },
    reset() {
      web.sent = new Headers()
      jar.clear()
      answered.length = 0
    },
  }
  return web
}
