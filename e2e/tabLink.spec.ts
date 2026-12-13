import type { Page } from '@playwright/test'

import { BILL_POST_PATH as POST } from './support/billRows'
import { slowConnection } from './support/slowConnection'
import { TAX_BUTTON, TAX_BUTTON_HREF } from './support/taxButton'
import { expect, test } from './support/test'

// A link to a tab (the Home page's "Estimate your tax split" button, #1283) opens that tab and
// brings the tabs into view, whether the visitor arrives by a fresh load or by a link on the site
// (a soft navigation, where the framework also scrolls)
const YOUR_SHARE = TAX_BUTTON_HREF

declare global {
  interface Window {
    next?: { router: { push: (href: string) => void } }
  }
}

for (const arrival of ['a fresh load', 'a link on the site'] as const) {
  test(`a tab link opens its tab and shows it, from ${arrival}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    if (arrival === 'a fresh load') await page.goto(YOUR_SHARE)
    else {
      await page.goto('/')
      await page.waitForFunction(() => Boolean(window.next?.router))
      // The button sits part way down the Home page, so the visitor has scrolled when they press it
      await page.evaluate(() => window.scrollTo(0, 300))
      await page.evaluate((href) => window.next?.router.push(href), YOUR_SHARE)
      await page.waitForURL(`**${YOUR_SHARE}`)
    }
    const tab = page.getByRole('tab', { name: /Your share/ })
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    // The tabs, not the top of the page, are on screen once the page has settled
    await page.waitForTimeout(1500)
    await expect(tab).toBeInViewport()
    expect(
      await page.evaluate(() => window.scrollY),
      'the page has scrolled to the tabs',
    ).toBeGreaterThan(300)
  })
}

// The right tab shows from the server's HTML and CSS alone (#1309): a visitor on a slow first load,
// with the page's scripts not yet run, must not see the first tab where the link named another
test('a tab link shows its tab before any page script has run', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route(/\.js(\?.*)?$/, (route) => route.abort())
  await page.goto(YOUR_SHARE)

  const tab = page.getByRole('tab', { name: /Your share/ })
  const other = page.getByRole('tab').first()
  const panelOf = (id: string | null) => page.locator(`[role="tabpanel"][aria-labelledby="${id}"]`)
  await expect(panelOf(await tab.getAttribute('id'))).toBeVisible()
  await expect(page.locator('[role="tabpanel"]:visible')).toHaveCount(1)
  // The tab button wears the selected look, and the one that is first does not
  const border = (locator: typeof tab) =>
    locator.evaluate((element) => getComputedStyle(element).borderTopColor)
  expect(await border(tab)).not.toEqual(await border(other))
  await expect(tab).toBeInViewport()
})

// Once the script has taken over, the link's target no longer decides: a reader can choose any tab
test('after a tab link opened its tab, another tab can still be chosen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(YOUR_SHARE)
  const yours = page.getByRole('tab', { name: /Your share/ })
  await expect(yours).toHaveAttribute('aria-selected', 'true')
  await page.waitForFunction(() => Boolean(document.querySelector('[data-tabs-ready]')))

  const first = page.getByRole('tab').first()
  await first.click()
  await expect(first).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('[role="tabpanel"]:visible')).toHaveCount(1)
  await expect(
    page.locator(`[role="tabpanel"][aria-labelledby="${await first.getAttribute('id')}"]`),
  ).toBeVisible()
})

// The Home page's real tax button (#1844), pressed again and again: whether the Home page was just
// loaded, was reached by a link on the site, or was opened before the latest release went out. The
// last is the owner's phone: a tab kept open for days while the site deploys several times a day.
// There the framework finds the page's build out of date and loads the next page in full, and it
// dropped the `#…` part on the way, so the article opened on its first tab.
const ROUNDS = 20

const ARRIVALS = [
  'a freshly loaded Home page',
  'Home reached by a link',
  'a Home page from an earlier release',
] as const

/** The server answers the page's in-site requests as a newer release would, as it does after a deploy */
const answerAsNewerRelease = (page: Page) =>
  page.route('**/*', async (route) => {
    if (route.request().headers()['rsc'] !== '1') return route.fallback()
    const response = await route.fetch()
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'x-nextjs-deployment-id': 'a-newer-release' },
    })
  })

for (const arrival of ARRIVALS) {
  test(`the Home tax button opens "Your share" every time, from ${arrival}`, async ({ page }) => {
    test.setTimeout(ROUNDS * 15_000)
    if (arrival === 'a Home page from an earlier release') await answerAsNewerRelease(page)

    for (let round = 1; round <= ROUNDS; round += 1) {
      await test.step(`round ${round}`, async () => {
        if (arrival === 'Home reached by a link') {
          await page.goto(POST)
          await page.locator('header').getByRole('link', { name: 'Sprecher East' }).click()
          await page.waitForURL((url) => url.pathname === '/')
        } else await page.goto('/')

        const button = page.getByRole('link', { name: TAX_BUTTON })
        await button.scrollIntoViewIfNeeded()
        await button.click()

        // Not the whole test's time: a round that lands without the tab's part fails at once
        await page.waitForURL(`**${TAX_BUTTON_HREF}`, { timeout: 15_000 })
        const tab = page.getByRole('tab', { name: /Your share/ })
        await expect(tab).toHaveAttribute('aria-selected', 'true')
        await expect(
          page.locator(`[role="tabpanel"][aria-labelledby="${await tab.getAttribute('id')}"]`),
        ).toBeVisible()
        await expect(page.locator('[role="tabpanel"]:visible')).toHaveCount(1)
        await expect(tab).toBeInViewport()
        expect(new URL(page.url()).hash, 'the address still names the tab').toBe(
          new URL(TAX_BUTTON_HREF, page.url()).hash,
        )
      })
    }
  })
}

// A slow first load (#1844): on a weak signal the browser shows the article while it is still
// arriving, long before the page's script runs. From the first frame that holds a panel to the
// moment the script takes over, no panel but "Your share" may be shown, in every engine, whether
// the visitor opens a shared link or presses the Home tax button. Until its own panel arrives the
// tab may show nothing, which is how a slow page looks anyway.
const SLOW_ROUNDS = 3

/**
 * Notes, on every frame the browser draws once a panel has arrived, which panels of the tabs holding
 * `anchor` are shown, and whether the script has taken over; a change is added to
 * `window.tabFrames`. A frame with panels but none shown is noted too, as an empty list. It runs in every page
 * the visit opens, before the page's own HTML, so the first frame with the tabs is in it.
 */
function recordTabFrames(anchor: string) {
  const frames: string[] = []
  Object.assign(window, { tabFrames: frames })
  const look = () => {
    const root = document.getElementById(anchor)?.closest('[data-tab-names]')
    const panels = root ? [...root.querySelectorAll(':scope > [role="tabpanel"]')] : []
    // The link targets come before the panels, so a frame can hold the tabs with no panel yet
    if (root && panels.length > 0) {
      const shown = panels
        .filter((panel) => getComputedStyle(panel).display !== 'none')
        .map((panel) => panel.getAttribute('data-tab-index'))
        .join(',')
      const frame = `${shown}${root.hasAttribute('data-tabs-ready') ? ' ready' : ''}`
      if (frames.at(-1) !== frame) frames.push(frame)
    }
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

for (const arrival of ['a shared link', 'the Home tax button'] as const) {
  test(`on a slow first load no panel but "Your share" is ever shown, from ${arrival}`, async ({
    page,
  }) => {
    test.setTimeout(SLOW_ROUNDS * 90_000)
    const anchor = new URL(TAX_BUTTON_HREF, 'http://x').hash.slice(1)
    await page.addInitScript(recordTabFrames, anchor)
    const slow = await slowConnection()
    try {
      for (let round = 1; round <= SLOW_ROUNDS; round += 1) {
        await test.step(`round ${round}`, async () => {
          if (arrival === 'a shared link') await page.goto(`${slow.origin}${TAX_BUTTON_HREF}`)
          else {
            await page.goto(`${slow.origin}/`)
            await page.getByRole('link', { name: TAX_BUTTON }).click()
          }
          await page.waitForURL(`**${TAX_BUTTON_HREF}`, { timeout: 60_000 })
          const tab = page.getByRole('tab', { name: /Your share/ })
          await expect(tab).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
          await page.locator('[data-tabs-ready]').first().waitFor({ timeout: 60_000 })

          const index = await tab.getAttribute('data-tab-index')
          const readFrames = () =>
            page.evaluate(() => (window as unknown as { tabFrames: string[] }).tabFrames)
          // The record is written on the next frame the browser draws, which can come a little
          // after the script has taken over
          await expect
            .poll(async () => (await readFrames()).at(-1), {
              message: 'the script ends on that panel',
              timeout: 10_000,
            })
            .toBe(`${index} ready`)
          const frames = await readFrames()
          // Before its own panel has arrived the tab may show nothing, but never another panel
          expect(
            frames.filter((frame) => !['', index].includes(frame.split(' ')[0])),
            `no frame shows a panel other than ${index} (frames seen: ${frames.join(' | ')})`,
          ).toEqual([])
          expect(
            frames.some((frame) => !frame.endsWith(' ready')),
            'the page was drawn before its script took over, so the slow load was tested',
          ).toBe(true)
          await expect(tab).toBeInViewport()
        })
      }
    } finally {
      await slow.close()
    }
  })
}
