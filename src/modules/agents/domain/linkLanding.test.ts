import { describe, expect, it } from 'vitest'

import {
  addressRefusal,
  isRedirect,
  LINK_CHECK_LIMITS,
  landsOnItsPage,
  samePage,
  verdictFor,
} from './linkLanding'

/*
 * The rules of the server-side link check (#2042): which page an address names, the verdict for
 * each answer, and which addresses are refused before any network is touched
 * (`scripts/link-check.mjs` reports the same verdicts in its own words); the network half is
 * `data/links/linkCheck.test.ts`.
 */

describe('samePage', () => {
  it('treats http to https, www, a trailing slash and a fragment as the same page', () => {
    expect(samePage('http://example.org/form', 'https://www.example.org/form/#top')).toBe(true)
  })

  it('treats query parameters in a different order as the same page', () => {
    expect(samePage('https://a.org/x?b=2&a=1', 'https://a.org/x?a=1&b=2')).toBe(true)
  })

  it('treats another path, host or query as a different page', () => {
    expect(samePage('https://a.org/apply', 'https://a.org/')).toBe(false)
    expect(samePage('https://a.org/x', 'https://b.org/x')).toBe(false)
    expect(samePage('https://a.org/x?id=5', 'https://a.org/x')).toBe(false)
  })

  it('compares the path case-sensitively but the host not', () => {
    expect(samePage('https://A.org/Doc', 'https://a.org/Doc')).toBe(true)
    expect(samePage('https://a.org/Doc', 'https://a.org/doc')).toBe(false)
  })
})

describe('verdictFor', () => {
  const url = 'https://a.org/x'

  it('lands for a 2xx that stays on the page it names', () => {
    expect(verdictFor(url, { status: 200, finalUrl: url })).toBe('lands')
    expect(verdictFor(url, { status: 204, finalUrl: 'https://www.a.org/x/' })).toBe('lands')
  })

  it('is redirected for a 2xx that ends on another page', () => {
    expect(verdictFor(url, { status: 200, finalUrl: 'https://a.org/' })).toBe('redirected')
  })

  it('asks for a check by hand when the site refuses scripts', () => {
    for (const status of [401, 403, 429])
      expect(verdictFor(url, { status, finalUrl: url })).toBe('check-by-hand')
  })

  it('is broken for any other status outside 2xx', () => {
    for (const status of [100, 304, 404, 410, 500, 503])
      expect(verdictFor(url, { status, finalUrl: url })).toBe('broken')
  })

  it('is unreachable when no answer came, and refused when the address was refused', () => {
    expect(verdictFor(url, { error: 'ETIMEDOUT' })).toBe('unreachable')
    expect(verdictFor(url, { refused: 'private-address' })).toBe('refused')
  })
})

describe('landsOnItsPage', () => {
  it('passes only a link that lands', () => {
    expect(landsOnItsPage({ url: 'https://a.org/', verdict: 'lands' })).toBe(true)
    for (const verdict of [
      'redirected',
      'check-by-hand',
      'broken',
      'refused',
      'unreachable',
    ] as const)
      expect(landsOnItsPage({ url: 'https://a.org/', verdict })).toBe(false)
  })
})

describe('addressRefusal', () => {
  it('accepts http and https on their default ports', () => {
    expect(addressRefusal('https://www.cityofmadison.com/parks')).toBeNull()
    expect(addressRefusal('http://example.org:80/a')).toBeNull()
    expect(addressRefusal('https://example.org:443/a?b=1#c')).toBeNull()
    expect(addressRefusal('https://[2606:4700::1]/')).toBeNull()
    expect(addressRefusal('https://93.184.215.14/')).toBeNull()
  })

  it('refuses what is not an address', () => {
    expect(addressRefusal('not a url')).toBe('malformed')
    expect(addressRefusal('')).toBe('malformed')
  })

  it('refuses any scheme but http and https', () => {
    for (const address of [
      'ftp://example.org/',
      'file:///etc/passwd',
      'gopher://example.org/',
      'data:text/html,hi',
      'javascript:alert(1)',
      'ws://example.org/',
    ])
      expect(addressRefusal(address)).toBe('scheme')
  })

  it('refuses any port but the scheme’s default', () => {
    expect(addressRefusal('https://example.org:80/')).toBe('port')
    expect(addressRefusal('http://example.org:8080/')).toBe('port')
    expect(addressRefusal('http://example.org:443/')).toBe('port')
    expect(addressRefusal('https://example.org:22/')).toBe('port')
  })

  it('refuses credentials in the address', () => {
    expect(addressRefusal('https://user@example.org/')).toBe('credentials')
    expect(addressRefusal('https://user:secret@example.org/')).toBe('credentials')
    expect(addressRefusal('https://:secret@example.org/')).toBe('credentials')
  })

  it('refuses reserved and local names, whatever their case or final dots', () => {
    for (const address of [
      'http://localhost/',
      'http://LOCALHOST./',
      'http://localhost../',
      'http://printer.local.../',
      'http://app.localhost/',
      'http://printer.local/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://site.invalid/',
      'http://router.home.arpa/',
      'http://intranet/',
      'http://intranet./',
      'http://intranet../',
    ])
      expect(addressRefusal(address)).toBe('reserved-name')
  })
})

describe('isRedirect', () => {
  it('follows only the statuses that name a new address', () => {
    for (const status of [301, 302, 303, 307, 308]) expect(isRedirect(status)).toBe(true)
    for (const status of [200, 300, 304, 305, 404]) expect(isRedirect(status)).toBe(false)
  })
})

describe('LINK_CHECK_LIMITS', () => {
  it('holds the limits the issue sets', () => {
    expect(LINK_CHECK_LIMITS).toEqual({
      timeoutMs: 10_000,
      maxRedirects: 5,
      concurrency: 4,
      linksPerItem: 30,
    })
  })
})
