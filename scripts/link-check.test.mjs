import { describe, expect, it } from 'vitest'

import {
  checkLinks,
  extractLinks,
  formatReport,
  main,
  parseArgs,
  samePage,
  verdictFor,
} from './link-check.mjs'

/** A fetch stand-in: each URL answers with the status and final URL the table gives. */
const fakeFetch = (table) => async (url) => {
  const hit = table[url]
  if (!hit) throw new Error(`unexpected fetch ${url}`)
  if (hit.error) throw Object.assign(new Error('fetch failed'), { cause: { code: hit.error } })
  const finalUrl = hit.finalUrl ?? url
  return {
    status: hit.status,
    url: finalUrl,
    redirected: finalUrl !== url,
    text: async () => hit.html ?? '',
    body: { cancel: async () => {} },
  }
}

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

  it('is ok for a 200 that stays on the page', () => {
    expect(verdictFor({ url, status: 200, finalUrl: url })).toBe('ok')
  })

  it('flags a 200 that ends on a different page', () => {
    expect(verdictFor({ url, status: 200, finalUrl: 'https://a.org/' })).toBe('redirected')
  })

  it('calls a 404 or a 500 broken', () => {
    expect(verdictFor({ url, status: 404, finalUrl: url })).toBe('broken')
    expect(verdictFor({ url, status: 503, finalUrl: url })).toBe('broken')
  })

  it('asks for a check by hand when the site refuses scripts', () => {
    for (const status of [401, 403, 429]) {
      expect(verdictFor({ url, status, finalUrl: url })).toBe('check by hand')
    }
  })

  it('calls a network failure an error', () => {
    expect(verdictFor({ url, error: 'ENOTFOUND' })).toBe('error')
  })
})

describe('extractLinks', () => {
  const page = 'https://sprechereast.com/events/x'
  const html = `<html><body>
    <nav><a href="/">Home</a></nav>
    <main>
      <a href="https://www.cityofmadison.com/apply">Apply   now</a>
      <a href="/posts/y">Our post</a>
      <a href="#details">Details</a>
      <a href="mailto:hi@example.org">Email us</a>
      <a href="https://example.org/doc.pdf" aria-label="Read the plan (PDF)"><svg></svg></a>
      <a href="https://www.cityofmadison.com/apply">Apply again</a>
    </main>
    <footer><a href="https://github.com/x">Code</a></footer>
  </body></html>`

  it('lists the links in the main content with their text, resolved, skipping fragments and mailto', () => {
    expect(extractLinks(html, page)).toEqual([
      { text: 'Apply now', url: 'https://www.cityofmadison.com/apply' },
      { text: 'Our post', url: 'https://sprechereast.com/posts/y' },
      { text: 'Read the plan (PDF)', url: 'https://example.org/doc.pdf' },
      { text: 'Apply again', url: 'https://www.cityofmadison.com/apply' },
    ])
  })

  it('keeps only links to other sites when asked for outbound links', () => {
    expect(extractLinks(html, page, { outbound: true }).map((l) => l.url)).toEqual([
      'https://www.cityofmadison.com/apply',
      'https://example.org/doc.pdf',
      'https://www.cityofmadison.com/apply',
    ])
  })

  it('skips an unparsable href instead of stopping the page', () => {
    const html = '<main><a href="http://[bad">Bad</a><a href="https://ok.org/">Ok</a></main>'
    expect(extractLinks(html, page).map((l) => l.url)).toEqual(['https://ok.org/'])
  })

  it('falls back to the whole body when the page has no main element', () => {
    expect(extractLinks('<body><a href="https://a.org">A</a></body>', page)).toEqual([
      { text: 'A', url: 'https://a.org/' },
    ])
  })
})

describe('checkLinks', () => {
  it('fetches each address once and reports every link with its verdict', async () => {
    let calls = 0
    const fetch = async (...args) => {
      calls += 1
      return fakeFetch({
        'https://a.org/form': { status: 200, finalUrl: 'https://a.org/' },
      })(...args)
    }
    const results = await checkLinks(
      [
        { text: 'Apply', url: 'https://a.org/form' },
        { text: 'Apply again', url: 'https://a.org/form' },
      ],
      { fetch },
    )
    expect(calls).toBe(1)
    expect(results).toEqual([
      {
        text: 'Apply',
        url: 'https://a.org/form',
        status: 200,
        finalUrl: 'https://a.org/',
        verdict: 'redirected',
      },
      {
        text: 'Apply again',
        url: 'https://a.org/form',
        status: 200,
        finalUrl: 'https://a.org/',
        verdict: 'redirected',
      },
    ])
  })

  it('reports a network failure as an error with its code', async () => {
    const [result] = await checkLinks([{ text: '', url: 'https://gone.example/' }], {
      fetch: fakeFetch({ 'https://gone.example/': { error: 'ENOTFOUND' } }),
    })
    expect(result).toMatchObject({ verdict: 'error', error: 'ENOTFOUND' })
  })
})

describe('formatReport', () => {
  it('writes one line per link with verdict, status, text and where it landed', () => {
    const text = formatReport([
      {
        text: 'Form',
        url: 'https://a.org/f',
        status: 200,
        finalUrl: 'https://a.org/f',
        verdict: 'ok',
      },
      {
        text: 'Doc',
        url: 'https://a.org/d',
        status: 200,
        finalUrl: 'https://a.org/',
        verdict: 'redirected',
      },
      { text: '', url: 'https://x.example/', error: 'ENOTFOUND', verdict: 'error' },
    ])
    expect(text.split('\n')).toEqual([
      'ok            200  "Form"  https://a.org/f',
      'redirected    200  "Doc"  https://a.org/d -> https://a.org/',
      'error         ENOTFOUND  "(no text)"  https://x.example/',
    ])
  })

  it('shows no move when only the fragment, which a fetch never returns, differs', () => {
    const line = formatReport([
      {
        text: 'Rules',
        url: 'https://a.org/f#rules',
        status: 200,
        finalUrl: 'https://a.org/f',
        verdict: 'ok',
      },
    ])
    expect(line).toBe('ok            200  "Rules"  https://a.org/f#rules')
  })
})

describe('parseArgs', () => {
  it('reads addresses, pages and flags', () => {
    expect(
      parseArgs([
        'node',
        'x',
        '--page',
        'https://p.org/a',
        'https://l.org',
        '--outbound',
        '--json',
      ]),
    ).toEqual({
      pages: ['https://p.org/a'],
      links: ['https://l.org'],
      outbound: true,
      json: true,
    })
  })

  it('rejects an argument that is not an http address', () => {
    expect(() => parseArgs(['node', 'x', 'file.txt'])).toThrow(/not an http/)
  })
})

describe('main', () => {
  const lines = () => {
    const out = []
    return { out, write: (line) => out.push(line) }
  }

  it('exits 0 when every link lands on its own page', async () => {
    const { out, write } = lines()
    const code = await main(['node', 'x', 'https://a.org/f'], {
      fetch: fakeFetch({ 'https://a.org/f': { status: 200 } }),
      write,
    })
    expect(code).toBe(0)
    expect(out.join('\n')).toContain('ok')
  })

  it('exits 1 when a link is broken or lands elsewhere, and checks the links a page carries', async () => {
    const { out, write } = lines()
    const code = await main(['node', 'x', '--page', 'https://site.org/p', '--outbound'], {
      fetch: fakeFetch({
        'https://site.org/p': {
          status: 200,
          html: '<main><a href="https://a.org/form">Apply</a><a href="/home">Home</a></main>',
        },
        'https://a.org/form': { status: 200, finalUrl: 'https://a.org/' },
      }),
      write,
    })
    expect(code).toBe(1)
    expect(out.join('\n')).toContain('# https://site.org/p')
    expect(out.join('\n')).toContain(
      'redirected    200  "Apply"  https://a.org/form -> https://a.org/',
    )
    expect(out.join('\n')).not.toContain('/home')
  })

  it('exits 1 when the page itself answers outside 2xx, and does not read its body', async () => {
    const { out, write } = lines()
    const code = await main(['node', 'x', '--page', 'https://site.org/missing'], {
      fetch: fakeFetch({
        'https://site.org/missing': {
          status: 404,
          html: '<main><a href="https://a.org/">A</a></main>',
        },
      }),
      write,
    })
    expect(code).toBe(1)
    expect(out.join('\n')).toContain('could not read: the page answered 404')
  })

  it('exits 1 for a page that does not answer at all', async () => {
    const { write } = lines()
    const fetch = fakeFetch({ 'https://gone.example/p': { error: 'ENOTFOUND' } })
    expect(await main(['node', 'x', '--page', 'https://gone.example/p'], { fetch, write })).toBe(1)
  })

  it('exits 2 and explains the use when given nothing to check', async () => {
    const { out, write } = lines()
    expect(await main(['node', 'x'], { fetch: fakeFetch({}), write })).toBe(2)
    expect(out.join('\n')).toMatch(/usage/i)
  })
})
