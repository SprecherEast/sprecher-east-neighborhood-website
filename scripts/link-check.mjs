#!/usr/bin/env node
/**
 * The mechanical half of the link-landing check (#1852): does each link answer, and does it stay
 * on the page it names? It reports every link's final status and flags one that ends on a
 * different page than its address. Whether that page is what the link's text promises is read by
 * a person or a reviewer, never decided here.
 *
 *   node scripts/link-check.mjs <url>...                      # check these addresses
 *   node scripts/link-check.mjs --page <url>... [--outbound]  # check the links in each page's main content
 *   add --json for machine-readable output
 *
 * Verdicts: ok (2xx, same page), redirected (ended on a different page), broken (4xx or 5xx),
 * check by hand (the site refused a script: 401, 403, 429), error (no answer).
 * Exit 0: every link is ok. Exit 1: at least one is not, or a `--page` address does not answer 2xx.
 * Exit 2: bad arguments.
 * http to https, www, a trailing slash, a fragment and query order count as the same page.
 */
import { fileURLToPath } from 'node:url'

import { JSDOM } from 'jsdom'

const TIMEOUT_MS = 15_000
const CONCURRENCY = 6
const USER_AGENT = 'Mozilla/5.0 (compatible; link-check)'
const REQUEST_HEADERS = { 'user-agent': USER_AGENT, accept: 'text/html,*/*' }
const REFUSES_SCRIPTS = new Set([401, 403, 429])
const VERDICT_WIDTH = 14
const USAGE =
  'Usage: node scripts/link-check.mjs [--page <url>]... [--outbound] [--json] [<url>...]'

/** A host without its www. prefix, which names the same site. */
const bareHost = (address) => new URL(address).hostname.replace(/^www\./, '')

/** The parts of an address that decide which page it is. */
function pageKey(address) {
  const u = new URL(address)
  const host = bareHost(address)
  const path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : u.pathname
  u.searchParams.sort()
  return `${host}${u.port ? `:${u.port}` : ''}${path}?${u.searchParams}`
}

/** True when two addresses name the same page. */
export function samePage(a, b) {
  return pageKey(a) === pageKey(b)
}

/** The verdict for one checked link. */
export function verdictFor({ url, status, finalUrl, error }) {
  if (error) return 'error'
  if (REFUSES_SCRIPTS.has(status)) return 'check by hand'
  if (status < 200 || status >= 300) return 'broken'
  return samePage(url, finalUrl) ? 'ok' : 'redirected'
}

/** A link's accessible name: its label, else its text, else an image's alt text. */
function linkText(a) {
  const label = a.getAttribute('aria-label')?.trim()
  if (label) return label
  const text = a.textContent.replace(/\s+/g, ' ').trim()
  if (text) return text
  return a.querySelector('img[alt]')?.getAttribute('alt')?.trim() ?? ''
}

/** The http links in a page's main content (the body when there is none), resolved, in order. */
export function extractLinks(html, pageUrl, { outbound = false } = {}) {
  const { document } = new JSDOM(html, { url: pageUrl }).window
  const root = document.querySelector('main') ?? document.body
  const host = bareHost(pageUrl)
  return [...root.querySelectorAll('a[href]')]
    .filter((a) => !a.getAttribute('href').trim().startsWith('#'))
    .map((a) => ({ text: linkText(a), url: a.href }))
    .filter(({ url }) => isHttp(url))
    .filter(({ url }) => !outbound || bareHost(url) !== host)
}

/** True for a well-formed http(s) address; an unparsable href is skipped so it can't stop the page. */
function isHttp(address) {
  try {
    return /^https?:$/.test(new URL(address).protocol)
  } catch {
    return false
  }
}

/** Fetch one address, following redirects, and read only the status and where it ended. */
async function checkOne(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: REQUEST_HEADERS,
    })
    await res.body?.cancel()
    return { status: res.status, finalUrl: res.url || url }
  } catch (err) {
    return { error: String(err.cause?.code ?? err.name ?? err.message) }
  }
}

/** Check every link, fetching each address once, a few at a time. */
export async function checkLinks(links, { fetch: fetchImpl = globalThis.fetch } = {}) {
  const queue = [...new Set(links.map((l) => l.url))]
  const answers = new Map()
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      answers.set(url, await checkOne(url, fetchImpl))
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker))
  return links.map(({ text, url }) => {
    const answer = { url, ...answers.get(url) }
    return { text, ...answer, verdict: verdictFor(answer) }
  })
}

/** One line per link: verdict, status, text, address and, when it moved, where it landed. */
export function formatReport(results) {
  return results
    .map((r) => {
      const moved = r.finalUrl && r.finalUrl !== r.url.split('#')[0] ? ` -> ${r.finalUrl}` : ''
      const status = r.error ?? r.status
      return `${r.verdict.padEnd(VERDICT_WIDTH)}${status}  "${r.text || '(no text)'}"  ${r.url}${moved}`
    })
    .join('\n')
}

/** The command line: addresses, `--page` addresses and flags. */
export function parseArgs(argv) {
  const opts = { pages: [], links: [], outbound: false, json: false }
  const args = argv.slice(2)
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg === '--outbound') opts.outbound = true
    else if (arg === '--json') opts.json = true
    else if (arg === '--page') opts.pages.push(httpAddress(args[(i += 1)]))
    else opts.links.push(httpAddress(arg))
  }
  return opts
}

function httpAddress(value) {
  if (!/^https?:\/\//i.test(value ?? '')) throw new Error(`${value} is not an http(s) address`)
  return value
}

/** Run the check and write the report. Returns the exit code. */
export async function main(
  argv,
  { fetch: fetchImpl = globalThis.fetch, write = console.log } = {},
) {
  let opts
  try {
    opts = parseArgs(argv)
  } catch (err) {
    write(`${err.message}\n${USAGE}`)
    return 2
  }
  if (!opts.pages.length && !opts.links.length) {
    write(USAGE)
    return 2
  }
  const sections = []
  for (const page of opts.pages) {
    try {
      const res = await fetchImpl(page, {
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: REQUEST_HEADERS,
      })
      if (res.status < 200 || res.status >= 300) {
        await res.body?.cancel()
        sections.push({ page, error: `the page answered ${res.status}`, results: [] })
        continue
      }
      const links = extractLinks(await res.text(), res.url || page, { outbound: opts.outbound })
      sections.push({ page, results: await checkLinks(links, { fetch: fetchImpl }) })
    } catch (err) {
      sections.push({ page, error: String(err.cause?.code ?? err.message), results: [] })
    }
  }
  if (opts.links.length) {
    const links = opts.links.map((url) => ({ text: '', url }))
    sections.push({ page: null, results: await checkLinks(links, { fetch: fetchImpl }) })
  }
  if (opts.json) write(JSON.stringify(sections, null, 2))
  else {
    for (const s of sections) {
      if (s.page) write(`# ${s.page}${s.error ? ` (could not read: ${s.error})` : ''}`)
      if (s.results.length) write(formatReport(s.results))
    }
  }
  const bad = sections.some((s) => s.error || s.results.some((r) => r.verdict !== 'ok'))
  return bad ? 1 : 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv)
