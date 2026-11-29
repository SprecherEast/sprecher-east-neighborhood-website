import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { BUILD_COMMAND, DEFAULT_OUT, execute, readInputs, renderPage } from './build-page.mjs'
import { buildPageData } from './page/readGraph.mjs'
import { TEST_GRAPH, TEST_HISTORY, TEST_SNAPSHOT } from './page/testGraph.mjs'

const TEMPLATE = fs.readFileSync('scripts/knowledge-map/page/template.html', 'utf8')
const BUILT = '2026-11-29T20:00:00.000Z'
const dataOf = (graph = TEST_GRAPH) =>
  buildPageData({ graph, builtAt: BUILT, buildCommand: BUILD_COMMAND })

const folders = []
function repoWith({ graph = TEST_GRAPH, history, snapshot } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'map-page-'))
  folders.push(root)
  fs.mkdirSync(path.join(root, 'docs/knowledge'), { recursive: true })
  if (graph) fs.writeFileSync(path.join(root, 'docs/knowledge/graph.json'), JSON.stringify(graph))
  fs.mkdirSync(path.join(root, '.knowledge-map'), { recursive: true })
  if (history)
    fs.writeFileSync(path.join(root, '.knowledge-map/history.json'), JSON.stringify(history))
  if (snapshot)
    fs.writeFileSync(path.join(root, '.knowledge-map/snapshot.json'), JSON.stringify(snapshot))
  return root
}
afterEach(() => folders.splice(0).forEach((f) => fs.rmSync(f, { recursive: true, force: true })))

describe('renderPage (#1463)', () => {
  it('fills the title, the theme key and the data into the template', () => {
    const html = renderPage({ data: dataOf(), template: TEMPLATE, themeKey: 'payload-theme' })
    expect(html).toContain('<title>Sprecher East system map</title>')
    expect(html.match(/'payload-theme'/g)).toHaveLength(2)
    expect(html).not.toMatch(/@@[A-Z_]+@@/)
    const json = /<script type="application\/json" id="kdata">([\s\S]*?)<\/script>/.exec(html)[1]
    expect(JSON.parse(json).nodes).toHaveLength(12)
  })

  it('cannot be broken out of by what the graph says: text with a closing script tag stays data', () => {
    const graph = structuredClone(TEST_GRAPH)
    graph.nodes[0].summary = '</script><img src=x onerror=alert(1)>    '
    const html = renderPage({ data: dataOf(graph), template: TEMPLATE, themeKey: 'k' })
    expect(html).not.toContain('<img src=x')
    const json = /<script type="application\/json" id="kdata">([\s\S]*?)<\/script>/.exec(html)[1]
    expect(JSON.parse(json).nodes[0].summary).toBe(graph.nodes[0].summary)
  })

  it('escapes the title it is given', () => {
    const data = dataOf()
    data.meta.title = 'A <b>&</b> "map"'
    const html = renderPage({ data, template: TEMPLATE, themeKey: 'k' })
    expect(html).toContain('<title>A &lt;b&gt;&amp;&lt;/b&gt; &quot;map&quot;</title>')
  })

  it('refuses a template that has lost a marker', () => {
    expect(() => renderPage({ data: dataOf(), template: '<html></html>', themeKey: 'k' })).toThrow(
      /missing the .*marker/,
    )
  })

  it('is one self-contained file: no outside script, style, font, image or request, and no network call in its code', () => {
    const html = renderPage({ data: dataOf(), template: TEMPLATE, themeKey: 'k' })
    // what the page is made of, without its data (the data holds the GitHub links a reader may follow)
    const code = html.replace(/<script type="application\/json" id="kdata">[\s\S]*?<\/script>/, '')
    // the one address in the code is the SVG namespace: a name, not a request
    expect(code.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:\/\//)
    expect(code).not.toMatch(/<(link|iframe|object|embed|img|video|audio)\b/i)
    expect(code).not.toMatch(/<script[^>]*\ssrc=/i)
    expect(code).not.toMatch(/@import|url\(/)
    for (const call of [
      'fetch(',
      'XMLHttpRequest',
      'WebSocket',
      'sendBeacon',
      'EventSource',
      'importScripts',
      'import(',
    ]) {
      expect(code, call).not.toContain(call)
    }
  })
})

describe('the command (#1463)', () => {
  const asOf = () => new Date(BUILT)

  it('scans first (the map data, then its history and issues), then writes the page', () => {
    const root = repoWith({ history: TEST_HISTORY, snapshot: TEST_SNAPSHOT })
    const scan = vi.fn()
    const log = vi.fn()
    const code = execute({ argv: [], root, scan, now: asOf, log })
    expect(code).toBe(0)
    expect(scan.mock.calls).toEqual([
      [['run', 'knowledge:map']],
      [['run', 'knowledge:map', '--', '--extras'], {}],
    ])
    const html = fs.readFileSync(path.join(root, DEFAULT_OUT), 'utf8')
    expect(html).toContain('"builtAt":"2026-11-29T20:00:00.000Z"')
    expect(html).toContain('"issues":2')
    expect(log).toHaveBeenCalledWith(expect.stringContaining(`Wrote ${DEFAULT_OUT}`))
  })

  it("reads the history from the checkout's git folder when a release build has none of its own", () => {
    const root = repoWith()
    const scan = vi.fn()
    const env = { KNOWLEDGE_MAP_GIT_DIR: '/runner/checkout/.git' }
    execute({ argv: [], root, scan, now: asOf, log: vi.fn(), env })
    // only the history needs it: the scan that writes the graph is run as it is
    expect(scan.mock.calls[0]).toEqual([['run', 'knowledge:map']])
    expect(scan.mock.calls[1][1]).toEqual({ GIT_DIR: '/runner/checkout/.git' })
  })

  it('writes where --out says, and runs no scan with --no-scan', () => {
    const root = repoWith()
    const scan = vi.fn()
    execute({
      argv: ['--no-scan', '--out', 'somewhere/map.html'],
      root,
      scan,
      now: asOf,
      log: vi.fn(),
    })
    expect(scan).not.toHaveBeenCalled()
    expect(fs.existsSync(path.join(root, 'somewhere/map.html'))).toBe(true)
  })

  it('still builds, and says so, when the history and the open issues cannot be read', () => {
    const root = repoWith()
    const scan = vi.fn((args) => {
      if (args.includes('--extras')) throw new Error('no git, no token')
    })
    const log = vi.fn()
    expect(execute({ argv: [], root, scan, now: asOf, log })).toBe(0)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('could not be read'))
    const html = fs.readFileSync(path.join(root, DEFAULT_OUT), 'utf8')
    expect(html).toContain('"history":{"available":false')
    expect(html).toContain('"snapshot":{"available":false')
  })

  it('fails with the command to run when there is no graph', () => {
    const root = repoWith({ graph: null })
    expect(() => readInputs(root)).toThrow(/npm run knowledge:map/)
  })

  it('stops when the scan itself fails, so a stale page is never published', () => {
    const root = repoWith()
    const scan = () => {
      throw new Error('the scan failed')
    }
    expect(() => execute({ argv: [], root, scan, now: asOf, log: vi.fn() })).toThrow(
      'the scan failed',
    )
    expect(fs.existsSync(path.join(root, DEFAULT_OUT))).toBe(false)
  })
})
