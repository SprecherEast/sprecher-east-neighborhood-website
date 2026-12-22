import type { Page } from '@playwright/test'

import { PAST_POST_COUNT, pastPostSlug, pastPostTitle } from './support/pastNews'
import { expect, expectAccessible, test } from './support/test'

// Past news (#1817): a post whose "Current until" day has passed leaves the News list, keeps its
// address, and is listed under Past news, which the News list links to. Walked as a resident would,
// on a phone and a desktop, at the six widths in both themes. The seed is `e2e/pastNewsSeed.ts`.

const WIDTHS = [320, 430, 768, 1024, 1280, 1920]
const TARGET = 44
/** Tailwind's `lg` breakpoint, where the UI kit's small button stops growing to a touch target */
const LG_WIDTH = 1024
/** The small button's height from `lg` up (`min-h-9`) */
const DESKTOP_MIN = 36
const NEWEST = PAST_POST_COUNT - 1

/** Whether the page is wider than the window, which would make a reader scroll sideways */
const overflows = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)

test.describe('Past news', () => {
  test('the News list links to it, and no longer lists a post whose day has passed', async ({
    page,
  }) => {
    await page.goto('/posts')
    await expect(page.getByRole('heading', { name: pastPostTitle(NEWEST) })).toHaveCount(0)

    const link = page.getByRole('link', { name: 'See past news' })
    const box = await link.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(TARGET)
    // It ends the list on the end-of-list line's axis, below it with the footer's own gap
    const end = await page.getByText(/^That's all \d+ posts$/).boundingBox()
    const centre = (b: { x: number; width: number }) => b.x + b.width / 2
    expect(end && box && Math.abs(centre(end) - centre(box))).toBeLessThanOrEqual(1)
    expect(end && box && box.y - (end.y + end.height)).toBeGreaterThanOrEqual(16)
    await expectAccessible(page)

    await link.click()
    await expect(page).toHaveURL(/\/past-news$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Past News' })).toBeVisible()

    // Past news's own page leads back to the News list
    await page.getByRole('link', { name: 'Back to the latest news' }).click()
    await expect(page).toHaveURL(/\/posts$/)
  })

  test('lists a page of past posts, newest first, then loads the rest', async ({ page }) => {
    await page.goto('/past-news')
    const cards = page.getByRole('heading', { level: 2, name: /^Past news check \d+$/ })
    await expect(cards).toHaveCount(12)
    await expect(cards.first()).toHaveText(pastPostTitle(NEWEST))
    await expectAccessible(page)

    const more = page.getByRole('link', { name: 'Load more past posts' })
    const box = await more.boundingBox()
    // The UI kit's small button is a 44 px target on a phone and shrinks from its `lg` width up,
    // where a mouse points (`TOUCH_MIN_HEIGHT`, src/platform/ui/layoutSizes.ts)
    const phone = (page.viewportSize()?.width ?? 0) < LG_WIDTH
    expect(box?.height).toBeGreaterThanOrEqual(phone ? TARGET : DESKTOP_MIN)
    await more.click()
    await expect(cards).toHaveCount(PAST_POST_COUNT)
    await expect(page.getByText(`That's all ${PAST_POST_COUNT} past posts`)).toBeVisible()
  })

  test('a past post still opens at its own address', async ({ page }) => {
    const response = await page.goto(`/posts/${pastPostSlug(0)}`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: pastPostTitle(0) })).toBeVisible()
  })

  test('a page past the end of Past news is not found', async ({ page }) => {
    const response = await page.goto('/past-news/page/9')
    expect(response?.status()).toBe(404)
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`fits every width in the ${theme} theme`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        for (const path of ['/posts', '/past-news']) {
          await page.goto(path)
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
          expect(await overflows(page), `${path} at ${width} px`).toBe(false)
          await testInfo.attach(`${path.slice(1)}-${width}-${theme}.png`, {
            body: await page.screenshot({ fullPage: true }),
            contentType: 'image/png',
          })
        }
      }
    })
  }
})
