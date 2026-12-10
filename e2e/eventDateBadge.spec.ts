import { readFileSync } from 'node:fs'

import type { Page } from '@playwright/test'

import { PICTURE_EVENT_SLUG } from './support/featuredPicturePages'
import { expect, test } from './support/test'

// An event's picture leaves its top-left corner empty for the date badge (#1347). The corner is
// `CLEAR_ZONE` on a canvas `W` wide in the illustration settings, read from there so the two agree:
// as a share of the picture's width, it holds in both directions on any picture's proportions.
const settings = readFileSync('scripts/illustrations/settings.py', 'utf8')
const canvasWidth = Number(/^W, H = (\d+)/m.exec(settings)?.[1])
const [, , clearRight, clearBottom] = (/^CLEAR_ZONE = \(([^)]*)\)/m.exec(settings)?.[1] ?? '')
  .split(',')
  .map(Number)
const CORNER = Math.min(clearRight, clearBottom) / canvasWidth

const WIDTHS = [320, 430, 768, 1024, 1280, 1920]

const measure = (page: Page, picture: string) =>
  page.evaluate((selector) => {
    const box = document.querySelector(selector)
    const badge = box?.querySelector('[aria-hidden="true"]')
    if (!box || !badge) throw new Error(`No badge over ${selector}`)
    const b = box.getBoundingClientRect()
    const d = badge.getBoundingClientRect()
    return {
      width: b.width,
      left: d.left - b.left,
      top: d.top - b.top,
      right: d.right - b.left,
      bottom: d.bottom - b.top,
      month: getComputedStyle(badge.firstElementChild as Element).fontSize,
    }
  }, picture)

// The event page keeps the card's date badge over its picture (#1829), inside the empty corner
test.describe('the date badge over an event picture', () => {
  for (const width of WIDTHS) {
    test(`sits in the picture's empty corner on the event page at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/events/${PICTURE_EVENT_SLUG}`)
      const m = await measure(page, 'article figure .\\@container')

      expect(m.left, `${width}px: in from the left edge`).toBeGreaterThan(0)
      expect(m.top, `${width}px: in from the top edge`).toBeGreaterThan(0)
      expect(m.right, `${width}px: inside the corner's width`).toBeLessThanOrEqual(CORNER * m.width)
      expect(m.bottom, `${width}px: inside the corner's height`).toBeLessThanOrEqual(
        CORNER * m.width,
      )
      // Never bigger than the card's badge: its month is at most the type's 12px
      expect(parseFloat(m.month)).toBeLessThanOrEqual(12)
    })
  }

  // A phone's card can be narrower than 297px, where the badge shrinks with it
  for (const width of [320, 1280]) {
    test(`sits in the corner of the card’s picture on the events page at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/events')
      const card = page.locator('article', { hasText: 'Picture event check' }).first()
      await expect(card).toBeVisible()
      const m = await card.evaluate((article) => {
        const box = article.querySelector('.\\@container') as Element
        const badge = box.querySelector('[aria-hidden="true"]') as Element
        const b = box.getBoundingClientRect()
        const d = badge.getBoundingClientRect()
        return { width: b.width, right: d.right - b.left, bottom: d.bottom - b.top }
      })

      expect(m.right).toBeLessThanOrEqual(CORNER * m.width)
      expect(m.bottom).toBeLessThanOrEqual(CORNER * m.width)
    })
  }
})
