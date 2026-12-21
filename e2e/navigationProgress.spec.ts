import type { Page } from '@playwright/test'

import { expect, test } from './support/test'

// The bar along the top of the screen while the next page loads, and the placeholder of a page built
// on each visit (#1966). The server is made slow for one page, as a phone network or a busy server
// would be, and a resident follows a link to it.

const bar = (page: Page) => page.locator('[data-navigation-progress]')
const DELAY_MS = 2_000

/**
 * Holds back the page's own content for a while, as a slow network would. With `prefetch: 'refuse'`
 * the page's prefetch fails too, as for a link the phone hasn't prefetched yet, so the tap has to
 * wait for the server. Set it up before the first page loads, so no prefetch slips past.
 */
async function slowDown(page: Page, path: string, { prefetch }: { prefetch: 'allow' | 'refuse' }) {
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      const headers = route.request().headers()
      if (headers.rsc !== '1') return route.continue()
      if (headers['next-router-prefetch']) {
        return prefetch === 'refuse' ? route.abort() : route.continue()
      }
      await Promise.race([released, page.waitForTimeout(DELAY_MS)])
      return route.continue()
    },
  )
  return release
}

const sizes = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } }

/** The link with this name, in the header on a desktop and in the opened menu on a phone */
async function headerLink(page: Page, width: keyof typeof sizes, name: string) {
  if (width === 'desktop') return page.locator('header').getByRole('link', { name, exact: true })
  await page.getByRole('button', { name: 'Open menu' }).click()
  return page.getByRole('dialog').getByRole('link', { name, exact: true })
}

for (const width of ['phone', 'desktop'] as const) {
  test(`a slow page move shows the bar until the page is there, on a ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize(sizes[width])
    const release = await slowDown(page, '/contact', { prefetch: 'refuse' })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // On a phone the menu closes as the link is tapped, and the bar still shows
    await (await headerLink(page, width, 'Contact')).click()
    await expect(bar(page)).toHaveAttribute('data-state', 'loading')
    await expect(page.locator('main')).toHaveAttribute('aria-busy', 'true')

    release()
    await page.waitForURL((url) => url.pathname === '/contact')
    await expect(bar(page)).toHaveAttribute('data-state', 'idle')
    await expect(page.locator('main')).not.toHaveAttribute('aria-busy', /.*/)
  })

  test(`a page built on each visit shows its placeholder at once, on a ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize(sizes[width])
    const release = await slowDown(page, '/search', { prefetch: 'allow' })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    await (await headerLink(page, width, 'Search')).click()
    await expect(page.locator('[data-page-placeholder="list"]')).toBeVisible()

    release()
    await expect(page.getByRole('heading', { level: 1, name: 'Search' })).toBeVisible()
    await expect(page.locator('[data-page-placeholder]')).toHaveCount(0)
    await expect(bar(page)).toHaveAttribute('data-state', 'idle')
  })
}

/** Writes down every state the bar takes, so a flash between two checks is still caught */
async function watchBar(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { barStates: seen })
    const element = document.querySelector('[data-navigation-progress]')
    if (!element) return
    new MutationObserver(() => seen.push(element.getAttribute('data-state') ?? '')).observe(
      element,
      { attributes: true, attributeFilter: ['data-state'] },
    )
  })
  return () => page.evaluate(() => (window as unknown as { barStates: string[] }).barStates)
}

test('a quick page move shows no bar at all', async ({ page }) => {
  await page.setViewportSize(sizes.desktop)
  await page.goto('/search')
  await page.waitForLoadState('networkidle')
  const barStates = await watchBar(page)
  await page.locator('header').getByRole('link').first().click()
  await page.waitForURL((url) => url.pathname === '/')
  await page.waitForTimeout(500)
  expect(await barStates()).toEqual([])
})

// The logo on Home, or the open page's own item in the menu: the address never changes, so a bar
// started on the tap would wait for nothing
test('a tap on a link to the page already open shows no bar', async ({ page }) => {
  await page.setViewportSize(sizes.desktop)
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const barStates = await watchBar(page)
  await page.locator('header').getByRole('link').first().click()
  await page.waitForTimeout(1_000)
  expect(page.url()).toMatch(/\/$/)
  expect(await barStates()).toEqual([])
})

test('the bar and the placeholder stand still for a reader who asked for less motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize(sizes.desktop)
  const releaseContact = await slowDown(page, '/contact', { prefetch: 'refuse' })
  const releaseSearch = await slowDown(page, '/search', { prefetch: 'allow' })
  await page.goto('/')
  await page.waitForLoadState('networkidle')

  await (await headerLink(page, 'desktop', 'Contact')).click()
  await expect(bar(page)).toHaveAttribute('data-state', 'loading')
  const fill = bar(page).locator('div')
  expect(await fill.evaluate((element) => getComputedStyle(element).animationName)).toBe('none')
  releaseContact()
  await page.waitForURL((url) => url.pathname === '/contact')

  await (await headerLink(page, 'desktop', 'Search')).click()
  await expect(page.locator('[data-page-placeholder="list"] .bg-muted').first()).toHaveCSS(
    'animation-name',
    'none',
  )
  releaseSearch()
})
