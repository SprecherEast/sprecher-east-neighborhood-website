// @vitest-environment jsdom
import React from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { Tabs } from '@/platform/ui/Tabs.client'
import { TAB_LINK_SCRIPT, TabLinkScript } from './TabLinkScript'
import { TAB_ITEMS } from '@/platform/ui/testing/tabsFixtures'

// The page's first script (#1844): it marks the tabs a link names as soon as they arrive, before any
// panel is drawn, so a slow first load never shows the first tab where the link named another
const runAt = (hash: string) => {
  window.history.replaceState(null, '', `/post${hash}`)
  // The script runs as the browser runs it: from its text
  new Function(TAB_LINK_SCRIPT)()
}
// The tabs as the server draws them, arriving after the script, as the page's body does
const arrive = (anchor?: string) => {
  const items = TAB_ITEMS.map((item, index) => (index === 1 ? { ...item, anchor } : item))
  document.body.innerHTML = renderToString(
    <Tabs label="Budget views" items={items} defaultValue="money" />,
  )
  const tabs = document.querySelector<HTMLElement>('[data-tab-names]')
  if (!tabs) throw new Error('the tabs did not render')
  return tabs
}
// The watcher answers once the browser has added the piece, before the next frame
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

afterEach(() => {
  document.dispatchEvent(new Event('DOMContentLoaded'))
  document.body.innerHTML = ''
})

describe('the tab a link names, marked as the page arrives (#1844)', () => {
  it('writes the number of the linked tab on its tabs', async () => {
    runAt('#tab-projects')
    const tabs = arrive('tab-projects')
    await settle()
    expect(tabs.dataset.tabOpen).toBe('1')
  })

  it('reads a link part written with escapes', async () => {
    runAt('#tab-proj%65cts')
    const tabs = arrive('tab-projects')
    await settle()
    expect(tabs.dataset.tabOpen).toBe('1')
  })

  it('leaves the tabs alone when the link names something else, or nothing', async () => {
    for (const hash of ['', '#main-content', '#%E0%A4%A']) {
      runAt(hash)
      const tabs = arrive('tab-projects')
      await settle()
      expect(tabs.dataset.tabOpen, hash || 'no link part').toBeUndefined()
      document.dispatchEvent(new Event('DOMContentLoaded'))
    }
  })

  it('stops watching once the page is read', async () => {
    runAt('#tab-projects')
    document.dispatchEvent(new Event('DOMContentLoaded'))
    const tabs = arrive('tab-projects')
    await settle()
    expect(tabs.dataset.tabOpen).toBeUndefined()
  })

  it('is a plain script, so it runs before the framework has loaded', () => {
    const html = renderToString(<TabLinkScript />)
    expect(html).toBe(`<script id="tab-link">${TAB_LINK_SCRIPT}</script>`)
    expect(html).not.toContain('__next_s')
  })
})
