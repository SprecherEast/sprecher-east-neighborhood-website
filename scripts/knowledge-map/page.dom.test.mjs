import axe from 'axe-core'
import { JSDOM } from 'jsdom'
import { afterEach, describe, expect, it } from 'vitest'

import { renderPage } from './build-page.mjs'
import { buildPageData } from './page/readGraph.mjs'
import { TEST_GRAPH, TEST_HISTORY, TEST_SNAPSHOT } from './page/testGraph.mjs'
import fs from 'node:fs'

const TEMPLATE = fs.readFileSync('scripts/knowledge-map/page/template.html', 'utf8')
const windows = []
afterEach(() => windows.splice(0).forEach((w) => w.close()))

/** The built page running in jsdom, which has no canvas: a stand-in that records nothing takes its place. */
function open({
  dark = true,
  reduced = false,
  history = TEST_HISTORY,
  snapshot = TEST_SNAPSHOT,
  width = 1280,
  stored = {},
} = {}) {
  const data = buildPageData({
    graph: TEST_GRAPH,
    history,
    snapshot,
    builtAt: '2026-11-29T20:00:00.000Z',
    buildCommand: 'npm run knowledge:page',
  })
  const html = renderPage({ data, template: TEMPLATE, themeKey: 'payload-theme' })
  const requests = []
  const opened = []
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://dev.example/map/',
    beforeParse(window) {
      const ctx = new Proxy(
        {},
        {
          get: (_t, name) =>
            name === 'measureText'
              ? () => ({ width: 10 })
              : name === 'createRadialGradient'
                ? () => ({ addColorStop() {} })
                : () => {},
          set: () => true,
        },
      )
      window.HTMLCanvasElement.prototype.getContext = () => ctx
      window.HTMLCanvasElement.prototype.setPointerCapture = () => {}
      window.innerWidth = width
      window.innerHeight = 800
      window.matchMedia = (q) => ({
        matches: q.includes('light') ? !dark : q.includes('reduce') ? reduced : false,
        addEventListener() {},
        removeEventListener() {},
      })
      window.fetch = (...a) => requests.push(a)
      window.XMLHttpRequest = class {
        open(...a) {
          requests.push(a)
        }
      }
      for (const [k, v] of Object.entries(stored)) window.localStorage.setItem(k, v)
      window.prompt = (message, now) => {
        window.__asked = (window.__asked ?? 0) + 1
        return window.__answer ?? now ?? null
      }
    },
  })
  const { window } = dom
  window.document.addEventListener(
    'click',
    (ev) => {
      const a = ev.target.closest && ev.target.closest('a[href^="vscode:"]')
      if (a) {
        opened.push(a.getAttribute('href'))
        ev.preventDefault()
      }
    },
    true,
  )
  windows.push(window)
  return { window, document: window.document, requests, opened }
}
const press = (w, key, target = w.document.body, init = {}) =>
  target.dispatchEvent(
    new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
  )
const click = (w, el, init = {}) =>
  el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, ...init }))
const pickFromSearch = (w, text) => {
  const input = w.document.getElementById('search')
  input.value = text
  input.dispatchEvent(new w.Event('input', { bubbles: true }))
  press(w, 'Enter', input)
}
const panelText = (d) => d.getElementById('panel').textContent
const layerInput = (d, key) => d.querySelector(`[data-layer="${key}"]`)

describe('the system map page in a browser (#1463)', () => {
  it('opens on the overview, ready, with a footer saying what it was built from, when and how to rebuild', () => {
    const { document } = open()
    expect(document.getElementById('app').getAttribute('aria-busy')).toBe('false')
    expect(document.getElementById('stats').textContent).toBe('5 of 12 parts shown · 0 links drawn')
    const footer = document.getElementById('foot').textContent
    expect(footer).toContain('12 parts, 14 relationships')
    expect(footer).toContain('2026-11-29 20:00 UTC')
    expect(footer).toContain('commit bbbbbbb')
    expect(footer).toContain('npm run knowledge:page')
  })

  it('shows a loading message until it is laid out, then removes it', async () => {
    const { document } = open()
    expect(document.getElementById('intro').textContent).toContain('Laying out the system map')
    await new Promise((r) => setTimeout(r, 1200))
    expect(document.getElementById('intro')).toBeNull()
  })

  it('makes no network request when it loads or when any control is used', () => {
    const { window, document, requests } = open()
    for (const key of ['1', '2', '3', 'e', 'c', 'm', 'l', 't', 'a', 'n', 'f', 'u', '?', 'Escape'])
      press(window, key)
    click(window, document.getElementById('bExpand'))
    pickFromSearch(window, 'events')
    expect(requests).toEqual([])
  })

  it('has one switch for each layer the scanner found, opening on the structure alone', () => {
    const { document } = open()
    const inputs = [...document.querySelectorAll('[data-layer]')]
    expect(inputs.map((i) => i.dataset.layer)).toEqual(['structure', 'code', 'data', 'docs'])
    expect(inputs.map((i) => i.checked)).toEqual([true, false, false, false])
  })

  it('draws a layer when it is switched on, by click or by its number key, and hides it again', () => {
    const { window, document } = open()
    expect(document.getElementById('stats').textContent).toContain('0 links drawn')
    // the structure is the tree; the first layer that draws links is "code"; the module is collapsed, so its links bundle
    document.getElementById('bExpand').click()
    layerInput(document, 'code').checked = true
    layerInput(document, 'code').dispatchEvent(new window.Event('change', { bubbles: true }))
    const withCode = document.getElementById('stats').textContent
    expect(withCode).toMatch(/12 of 12 parts shown · 1 links drawn/)
    press(window, '3') // layer 3 is "data"
    expect(layerInput(document, 'data').checked).toBe(true)
    expect(document.getElementById('stats').textContent).toContain('2 links drawn')
    press(window, '3')
    expect(layerInput(document, 'data').checked).toBe(false)
  })

  it("has one switch for each module, all on; a click hides a module's parts and a shift-click shows it alone", () => {
    const { window, document } = open()
    const chips = [...document.querySelectorAll('#modChips .chip')]
    expect(chips.map((c) => c.getAttribute('aria-pressed'))).toEqual([
      'true',
      'true',
      'true',
      'true',
    ])
    document.getElementById('bExpand').click()
    expect(document.getElementById('stats').textContent).toContain('12 of 12')
    click(window, chips[0]) // Events: five parts
    expect(chips[0].getAttribute('aria-pressed')).toBe('false')
    expect(document.getElementById('stats').textContent).toContain('7 of 12')
    click(window, chips[1], { shiftKey: true }) // News alone
    const now = [...document.querySelectorAll('#modChips .chip')].map((c) =>
      c.getAttribute('aria-pressed'),
    )
    expect(now).toEqual(['false', 'true', 'false', 'false'])
    click(window, document.querySelectorAll('#modChips .chip')[1], { shiftKey: true }) // again: all back
    expect(
      [...document.querySelectorAll('#modChips .chip')].every(
        (c) => c.getAttribute('aria-pressed') === 'true',
      ),
    ).toBe(true)
    press(window, 'n')
    expect(document.getElementById('stats').textContent).toContain('1 of 12') // only the site root stays
    press(window, 'a')
    expect(document.getElementById('stats').textContent).toContain('12 of 12')
  })

  it('finds a part by name, alias, path, route, field name, content type and fact, and selects it', () => {
    const { window, document } = open()
    const find = (text) => {
      const input = document.getElementById('search')
      input.value = text
      input.dispatchEvent(new window.Event('input', { bubbles: true }))
      return [...document.querySelectorAll('#results .res b')].map((b) => b.textContent)
    }
    expect(find('Events')[0]).toBe('Events')
    expect(find('calendar')).toContain('Events') // alias
    expect(find('modules/news/README')).toContain('News') // path
    expect(find('/events')).toContain('/events') // route
    expect(find('venue')).toContain('events') // field name of a content type
    expect(find('places')).toContain('places') // content type
    expect(find('zzzz')).toEqual([])
    expect(document.getElementById('results').textContent).toContain('Nothing matches')
    pickFromSearch(window, 'places')
    expect(document.querySelector('#panel h2').textContent).toBe('places')
    expect(document.getElementById('panel').classList.contains('on')).toBe(true)
  })

  it("opens a side panel with the part's type, summary, fields, typed relationships (clickable), watch-outs, open tasks and last change", () => {
    const { window, document } = open()
    pickFromSearch(window, 'Events')
    const text = panelText(document)
    expect(document.querySelector('#panel h2').textContent).toBe('Events')
    expect(text).toContain('Module')
    expect(text).toContain('The calendar.')
    expect(text).toContain('No recurring events.') // watch-out
    expect(text).toContain('2026-11-28') // last change
    expect(text).toContain('events: list cancelled events')
    expect(document.querySelector('#panel a[href*="/commit/bbbbbbb2"]')).not.toBeNull()
    expect(text).toMatch(/Open tasks/)
    expect(text).toContain('As of 2026-11-29')
    expect(text).toContain('#12')
    expect(document.querySelector('#panel a[href*="issues?q="]').getAttribute('href')).toContain(
      encodeURIComponent('src/modules/events/README.md'),
    )
    // typed relationships: "uses" the UI kit, "documented by" the note
    expect(text).toContain('uses')
    expect(text).toContain('documented by')
    expect(text).toContain('UI kit')
    // a relationship is clickable: it goes to that part
    const item = [...document.querySelectorAll('#panel .li')].find((b) =>
      b.textContent.includes('UI kit'),
    )
    click(window, item)
    expect(document.querySelector('#panel h2').textContent).toBe('UI kit')
    // fields of a content type, with their type and the field they point at
    pickFromSearch(window, 'collection events')
    expect(panelText(document)).toContain('venue')
    expect(panelText(document)).toContain('→ places')
    expect(panelText(document)).toContain('required')
  })

  it('says so, instead of leaving a gap, when there is no history and no open-issue snapshot', () => {
    const { window, document } = open({
      history: { available: false, reason: 'no history to read', nodes: {}, commits: [] },
      snapshot: null,
    })
    pickFromSearch(window, 'Events')
    expect(panelText(document)).toContain('Not in this build: no history to read')
    expect(panelText(document)).toContain('Not in this build: the open issues were not read')
    expect(document.querySelector('#panel a[href*="issues?q="]')).not.toBeNull()
    expect(document.getElementById('since').disabled).toBe(true)
  })

  it('marks the parts changed since a chosen earlier build, and lists them', () => {
    const { window, document } = open()
    const select = document.getElementById('since')
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Nothing marked',
      'Since 2026-11-20 · news: fix a typo (aaaaaaa)',
    ])
    select.value = '1'
    select.dispatchEvent(new window.Event('change', { bubbles: true }))
    const listed = [...document.querySelectorAll('#changedList .li .lab')].map((l) => l.textContent)
    expect(listed).toEqual(['events', 'Events'])
    expect(document.getElementById('changedNote').textContent).toContain('2 parts changed')
    click(window, document.querySelector('#changedList .li'))
    expect(panelText(document)).toContain('changed since the chosen build')
  })

  it('builds a GitHub link from the repo-relative path, and asks for the local checkout once and remembers it', () => {
    const { window, document, opened } = open()
    pickFromSearch(window, 'Events')
    const github = [...document.querySelectorAll('#panel a.btn')].find(
      (a) => a.textContent === 'Open on GitHub',
    )
    expect(github.getAttribute('href')).toBe(
      'https://github.com/SprecherEast/sprecher-east-neighborhood-website/blob/main/src/modules/events/README.md',
    )
    window.__answer = 'C:\\code\\sprecher-east\\'
    const editor = () =>
      [...document.querySelectorAll('#panel button.btn')].find(
        (b) => b.textContent === 'Open in editor',
      )
    click(window, editor())
    expect(window.__asked).toBe(1)
    expect(opened).toEqual(['vscode://file/C:/code/sprecher-east/src/modules/events/README.md'])
    expect(window.localStorage.getItem('sprecher-east-system-map-checkout')).toBe(
      'C:/code/sprecher-east',
    )
    click(window, editor())
    expect(window.__asked).toBe(1) // remembered: not asked again
    expect(opened).toHaveLength(2)
    expect(document.getElementById('editorNote').textContent).toContain('C:/code/sprecher-east')
  })

  it('remembers the checkout on this device across loads', () => {
    const { window, document, opened } = open({
      stored: { 'sprecher-east-system-map-checkout': '/home/me/se' },
    })
    pickFromSearch(window, 'News')
    click(
      window,
      [...document.querySelectorAll('#panel button.btn')].find(
        (b) => b.textContent === 'Open in editor',
      ),
    )
    expect(window.__asked).toBeUndefined()
    expect(opened).toEqual([
      'vscode://file//home/me/se/src/modules/news/README.md'.replace('file//', 'file/'),
    ])
  })

  it('traces the shortest path between two parts', () => {
    const { window, document } = open()
    pickFromSearch(window, 'UI kit')
    press(window, 'p')
    pickFromSearch(window, 'places')
    const text = panelText(document)
    expect(text).toContain('Traced path')
    expect(text).toMatch(/UI kit[\s\S]*Events[\s\S]*events[\s\S]*places/)
  })

  it('clears the selection, the path and the search with Escape, and closes the help first', () => {
    const { window, document } = open()
    pickFromSearch(window, 'Events')
    expect(document.getElementById('panel').classList.contains('on')).toBe(true)
    press(window, '?')
    expect(document.getElementById('help').classList.contains('on')).toBe(true)
    press(window, 'Escape')
    expect(document.getElementById('help').classList.contains('on')).toBe(false)
    expect(document.getElementById('panel').classList.contains('on')).toBe(true)
    press(window, 'Escape')
    expect(document.getElementById('panel').classList.contains('on')).toBe(false)
  })

  it('switches between the two layouts, by button and by M', () => {
    const { window, document } = open()
    const pressed = () =>
      [...document.querySelectorAll('#layoutSeg button')].map((b) => b.getAttribute('aria-pressed'))
    expect(pressed()).toEqual(['true', 'false'])
    press(window, 'm')
    expect(pressed()).toEqual(['false', 'true'])
    click(window, document.querySelector('#layoutSeg button[data-l=force]'))
    expect(pressed()).toEqual(['true', 'false'])
  })

  it('names every node type and every relationship type in the legend', () => {
    const { window, document } = open()
    press(window, 'l')
    const legend = document.getElementById('legend')
    expect(legend.classList.contains('on')).toBe(true)
    for (const label of [
      'Site',
      'Module',
      'Platform area',
      'Screen',
      'Collection',
      'Note',
      'Group',
      'Business rule',
      'Mystery',
    ]) {
      expect(legend.textContent, label).toContain(label)
    }
    for (const phrase of ['uses', 'points at', 'documents', 'contains'])
      expect(legend.textContent, phrase).toContain(phrase)
    // each entry has its own icon
    expect(legend.querySelectorAll('.row')[0].querySelectorAll('svg')).toHaveLength(9)
  })

  it('lists a shortcut in the help for every control', () => {
    const { document } = open()
    const help = document.getElementById('help').textContent
    for (const control of [
      document.getElementById('bExpand'),
      document.getElementById('bCollapse'),
      document.getElementById('bFit'),
      document.getElementById('bUnpin'),
      document.getElementById('bLegend'),
      document.getElementById('bTheme'),
      document.getElementById('bFull'),
      document.getElementById('bHelp'),
      document.getElementById('bEditor'),
      document.getElementById('bAllMods'),
      document.getElementById('bNoMods'),
    ]) {
      const key = control.querySelector('kbd').textContent
      expect(help, `${control.id} ${key}`).toContain(key)
    }
    expect(help).toContain('Esc')
    expect(help).toMatch(/Pinch/)
  })

  it("follows the visitor's theme, switches it, and remembers it under the site's own key", () => {
    const light = open({ dark: false })
    expect(light.document.documentElement.getAttribute('data-theme')).toBe('light')
    const { window, document } = open({ dark: true })
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    press(window, 't')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(window.localStorage.getItem('payload-theme')).toBe('light')
    const stored = open({ dark: true, stored: { 'payload-theme': 'light' } })
    expect(stored.document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('opens with everything settled when the visitor asks for reduced motion', () => {
    const { document } = open({ reduced: true })
    expect(document.getElementById('app').getAttribute('aria-busy')).toBe('false')
    expect(document.getElementById('stats').textContent).toContain('parts shown')
  })

  it('on a phone starts with the controls tucked away and lets the details take the screen', () => {
    const { window, document } = open({ width: 390 })
    expect(document.body.classList.contains('leftoff')).toBe(true)
    click(window, document.getElementById('showLeft'))
    expect(document.body.classList.contains('leftoff')).toBe(false)
    pickFromSearch(window, 'Events')
    expect(document.body.classList.contains('leftoff')).toBe(true)
    expect(document.getElementById('panel').classList.contains('on')).toBe(true)
  })

  it('uses the phone layout on a tablet width too (768 px)', () => {
    const { document } = open({ width: 768 })
    expect(document.body.classList.contains('leftoff')).toBe(true)
    expect(document.getElementById('showLeft')).not.toBeNull()
  })

  it('keeps the rebuild command outside the part of the footer a narrow screen drops', () => {
    const { document } = open({ width: 320 })
    const foot = document.getElementById('foot')
    expect(foot.textContent).toContain('Rebuild: npm run knowledge:page')
    const more = foot.querySelector('.more')
    expect(more.textContent).toContain('Built from the scanner')
    expect(more.textContent).not.toContain('npm run')
  })

  it('lets the overview be hidden and shown, starts hidden below a wide screen and open on a wide one', () => {
    const narrow = open({ width: 1280 })
    expect(narrow.document.body.classList.contains('minioff')).toBe(true)
    const toggle = narrow.document.getElementById('miniToggle')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    click(narrow.window, toggle)
    expect(narrow.document.body.classList.contains('minioff')).toBe(false)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(toggle.getAttribute('aria-label')).toBe('Hide the overview')
    const wide = open({ width: 1920 })
    expect(wide.document.body.classList.contains('minioff')).toBe(false)
  })

  for (const dark of [true, false]) {
    it(`has no accessibility violations an automated check can find (${dark ? 'dark' : 'light'} theme), with a part selected`, async () => {
      const { window, document } = open({ dark })
      pickFromSearch(window, 'Events')
      press(window, 'l')
      const results = await axe.run(document.documentElement, {
        window,
        // jsdom has no layout or computed colours: contrast is checked on the style sheet's own values (contrast.test.mjs)
        rules: { 'color-contrast': { enabled: false } },
      })
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([])
    })
  }
})
