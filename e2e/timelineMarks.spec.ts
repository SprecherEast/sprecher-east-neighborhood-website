import type { Page } from '@playwright/test'

import { expect, expectAccessible, hydrated, test } from './support/test'
import { dayLabel, TIMELINE_EVENT_SLUG, TIMELINE_POST_SLUG } from './support/timelineMarks'

// A timeline moves with the calendar by itself (#2291): past, next up and later come from today in
// Madison, in a post's tabs and on an event page, in a page kept since an earlier day, in any
// visitor's time zone and with scripting off. The seed is `e2e/timelineMarksSeed.ts`; its dates are
// days away from any edge tested here, so a run over midnight reads the same.

const POST = `/posts/${TIMELINE_POST_SLUG}`
const EVENT = `/events/${TIMELINE_EVENT_SLUG}`
const WIDTHS = [320, 430, 768, 1024, 1280, 1920]
const DAY_MS = 24 * 60 * 60 * 1000
const WORDS = ['Done', 'Past', 'Next up', 'Depends', 'Later', 'Cancelled', 'Moved']

const TODAY = ['Done', 'Past', 'Cancelled', 'Moved', 'Next up', 'Later', 'Depends']
const TEN_DAYS_ON = ['Done', 'Past', 'Cancelled', 'Moved', 'Past', 'Next up', 'Depends']

/** The word beside each milestone of the page's timelines, hidden tabs included */
const marks = (page: Page) =>
  page
    .locator('article ol[role="list"] > li')
    .filter({ has: page.locator('h3') })
    .evaluateAll(
      (items, words) =>
        items.map((item) => {
          const texts = [...item.querySelectorAll('span')].map((span) => span.textContent?.trim())
          return words.find((word) => texts.includes(word)) ?? null
        }),
      WORDS,
    )

const MINUTE_MS = 60 * 1000

/** A moment in the last minute, in Madison, of the day a milestone names */
function lastMinuteOf(label: string): number {
  let at = Date.now()
  while (dayLabel(new Date(at)) !== label) at += 60 * MINUTE_MS
  while (dayLabel(new Date(at)) === label) at += MINUTE_MS
  return at - MINUTE_MS
}

/** What goes wrong in the browser: React says so there when it can't take over the server's page */
function problems(page: Page): string[] {
  const seen: string[] = []
  page.on('pageerror', (error) => seen.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /hydrat|Minified React/i.test(message.text())) {
      seen.push(message.text())
    }
  })
  return seen
}

test.describe('A timeline', () => {
  test('marks the days that are over, whatever the editor last picked, in every tab', async ({
    page,
  }) => {
    const seen = problems(page)
    await page.goto(POST)
    await hydrated(page.getByRole('tab').first())
    await expect.poll(() => marks(page)).toEqual(['Past', 'Past', 'Past', 'Past', 'Next up'])
    await page.getByRole('tab', { name: /^January/ }).click()
    await expect(page.locator('li[aria-current="step"]:visible')).toContainText('Martin Luther')
    await expectAccessible(page)
    expect(seen).toEqual([])
  })

  test('on an event page keeps what the editor said and works out the rest', async ({ page }) => {
    await page.goto(EVENT)
    await expect.poll(() => marks(page)).toEqual(TODAY)
    await expectAccessible(page)
  })

  test('is right with scripting off', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
    const page = await context.newPage()
    await page.goto(EVENT)
    await expect.poll(() => page.locator('li[aria-current="step"]').count()).toBe(1)
    await expect(page.locator('li[aria-current="step"]')).toContainText('Supplies arrive, new day')
    await expect(page.locator('li').filter({ hasText: 'Sign-up opens' })).toContainText('Past')
    await context.close()
  })

  test('in a page kept for days shows today’s marks once it is open', async ({ page }) => {
    const seen = problems(page)
    // The server wrote this page on its own day; the visitor opens that copy ten days on
    await page.clock.setFixedTime(new Date(Date.now() + 10 * DAY_MS))
    await page.goto(EVENT)
    await expect.poll(() => marks(page)).toEqual(TEN_DAYS_ON)
    expect(seen).toEqual([])
  })

  test('left open overnight moves on when its reader comes back', async ({ page }) => {
    await page.goto(EVENT)
    await hydrated(page.locator('li[aria-current="step"]'))
    await expect.poll(() => marks(page)).toEqual(TODAY)
    await page.clock.setFixedTime(new Date(Date.now() + 10 * DAY_MS))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect.poll(() => marks(page)).toEqual(TEN_DAYS_ON)
  })

  for (const timezoneId of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
    test(`goes by the day in Madison for a visitor in ${timezoneId}`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({ timezoneId, baseURL })
      const page = await context.newPage()
      const seen = problems(page)
      // The next milestone is still to come in the last minute of its day in Madison, and over in
      // the first of the day after, when this visitor's own day is another one
      await page.goto(EVENT)
      const next = page.locator('li[aria-current="step"]')
      const lastMinute = lastMinuteOf((await next.locator('p').first().innerText()).trim())
      await page.clock.setFixedTime(new Date(lastMinute))
      await page.goto(EVENT)
      await expect.poll(() => marks(page)).toEqual(TODAY)
      await page.clock.setFixedTime(new Date(lastMinute + 2 * MINUTE_MS))
      await page.goto(EVENT)
      await expect.poll(() => marks(page)).toEqual(TEN_DAYS_ON)
      expect(seen).toEqual([])
      await context.close()
    })
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`fits every width in the ${theme} theme`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        for (const [name, path] of [
          ['post', `${POST}#tab-january`],
          ['event', EVENT],
        ] as const) {
          await page.goto(path)
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
          )
          expect(overflow, `${path} at ${width} px`).toBe(false)
          await testInfo.attach(`timeline-${name}-${width}-${theme}.png`, {
            body: await page.screenshot({ fullPage: true }),
            contentType: 'image/png',
          })
        }
      }
    })
  }

  // For the reviewer: both tabs close up, sharp enough to read, on a phone and on a desktop
  for (const width of [500, 1280]) {
    test(`reads clearly in each tab at ${width} px`, async ({ browser, baseURL }, testInfo) => {
      const context = await browser.newContext({
        baseURL,
        deviceScaleFactor: 3,
        viewport: { width, height: 900 },
      })
      const page = await context.newPage()
      await page.goto(POST)
      await expect.poll(() => marks(page)).toContain('Next up')
      for (const month of ['December', 'January']) {
        const tab = page.getByRole('tab', { name: new RegExp(`^${month}`) })
        await hydrated(tab)
        await tab.click()
        const panel = page.getByRole('tabpanel')
        await expect(panel.getByRole('heading', { name: `Closed in ${month}` })).toBeVisible()
        await testInfo.attach(`timeline-tab-${month.toLowerCase()}-${width}.png`, {
          body: await page.getByRole('tablist').locator('..').screenshot(),
          contentType: 'image/png',
        })
      }
      await context.close()
    })
  }
})
