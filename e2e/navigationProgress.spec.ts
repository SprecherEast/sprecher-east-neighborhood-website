import type { Page } from '@playwright/test'

import { expect, test } from './support/test'

// The bar along the top of the screen while the next page loads, and the placeholder of a page built
// on each visit (#1966). The server is made slow for one page, as a phone network or a busy server
// would be, and a resident follows a link to it.

const bar = (page: Page) => page.locator('[data-navigation-progress]')
const DELAY_MS = 2_000

/** Holds back the page's own content (not its prefetch) for a while, as a slow network would */
async function slowDown(page: Page, path: string) {
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      const headers = route.request().headers()
      const isPageContent = headers.rsc === '1' && !headers['next-router-prefetch']
      if (isPageContent) await Promise.race([released, page.waitForTimeout(DELAY_MS)])
      await route.continue()
    },
  )
  return release
}

for (const width of ['phone', 'desktop'] as const) {
  test(`a slow page shows the bar and its placeholder at once, then the page, on a ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize(
      width === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    )
    await page.goto('/')
    // The links on screen have had their prefetch, as a resident who looked at the page a moment
    await page.waitForLoadState('networkidle')
    const release = await slowDown(page, '/search')

    // On a phone the menu's links are prefetched once the menu opens
    if (width === 'phone') {
      await page.getByRole('button', { name: 'Open menu' }).click()
      await page.waitForLoadState('networkidle')
    }
    const links = width === 'phone' ? page.getByRole('dialog') : page.locator('header')
    await links.getByRole('link', { name: 'Search' }).click()

    await expect(bar(page)).toHaveAttribute('data-state', 'loading')
    await expect(page.locator('main')).toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('[data-page-placeholder="list"]')).toBeVisible()

    release()
    await expect(page.getByRole('heading', { level: 1, name: 'Search' })).toBeVisible()
    await expect(bar(page)).toHaveAttribute('data-state', 'idle')
    await expect(page.locator('main')).not.toHaveAttribute('aria-busy', /.*/)
  })
}

test('a quick page move shows no bar at all', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/search')
  await page.waitForLoadState('networkidle')
  // Every state the bar takes is written down, so a flash between two checks is still caught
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
  await page.locator('header').getByRole('link').first().click()
  await page.waitForURL((url) => url.pathname === '/')
  await page.waitForTimeout(500)
  expect(
    await page.evaluate(() => (window as unknown as { barStates: string[] }).barStates),
  ).toEqual([])
})

test('the bar stands still for a reader who asked for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const release = await slowDown(page, '/search')
  await page.locator('header').getByRole('link', { name: 'Search' }).click()
  await expect(bar(page)).toHaveAttribute('data-state', 'loading')
  const fill = bar(page).locator('div')
  expect(await fill.evaluate((element) => getComputedStyle(element).animationName)).toBe('none')
  await expect(page.locator('[data-page-placeholder="list"] .bg-muted').first()).toHaveCSS(
    'animation-name',
    'none',
  )
  release()
})
