import { readFileSync } from 'node:fs'

import type { Page } from '@playwright/test'

import { PICTURE_EVENT_SLUG } from './support/featuredPicturePages'
import { expect, test } from './support/test'

// The date badge over an event's picture stays within a share of the picture's width from its
// top-left corner (#1840), set once in globals.css and read from there so the two agree. That share
// clears every event drawing in use, the older ones too, which leave less room than the corner the
// illustration generator keeps (#1347). Its small shadow reaches a few pixels further, inside it.
const css = readFileSync('src/app/(frontend)/globals.css', 'utf8')
const REACH = Number(/--picture-badge-reach: ([\d.]+);/.exec(css)?.[1])
const SHADOW = Number(
  /--picture-badge-scale: min\(1rem, \(100cqw \* var\(--picture-badge-reach\) - (\d+)px\)/.exec(
    css,
  )?.[1],
)
// Its month stays at the site's smallest label size; narrower than 20rem, the tile is too small for
// that month, so the badge isn't drawn (#1840)
const SMALLEST_PICTURE = 20 * 16
const MONTH_PX = 12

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
      shown: getComputedStyle(badge).display !== 'none',
      left: d.left - b.left,
      top: d.top - b.top,
      right: d.right - b.left,
      bottom: d.bottom - b.top,
      month: parseFloat(getComputedStyle(badge.firstElementChild as Element).fontSize),
      monthInside: (() => {
        const t = (badge.firstElementChild as Element).getBoundingClientRect()
        return t.left >= d.left && t.right <= d.right && t.top >= d.top && t.bottom <= d.bottom
      })(),
    }
  }, picture)

const expectInCorner = (m: { width: number; right: number; bottom: number }, label: string) => {
  expect(m.right + SHADOW, `${label}: inside the corner's width`).toBeLessThanOrEqual(
    REACH * m.width,
  )
  expect(m.bottom + SHADOW, `${label}: inside the corner's height`).toBeLessThanOrEqual(
    REACH * m.width,
  )
}

// The event page keeps the card's date badge over its picture (#1829), inside the corner every
// event drawing leaves empty, or leaves it out where the picture is too small for it (#1840)
test.describe('the date badge over an event picture', () => {
  test('reads its corner and shadow from the stylesheet', () => {
    expect(REACH).toBeGreaterThan(0.1)
    expect(REACH).toBeLessThan(0.2)
    expect(SHADOW).toBeGreaterThan(0)
  })

  for (const width of WIDTHS) {
    test(`sits in the picture's empty corner on the event page at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/events/${PICTURE_EVENT_SLUG}`)
      const m = await measure(page, 'article figure .\\@container')

      if (m.width < SMALLEST_PICTURE) {
        expect(m.shown, `${width}px: left out on a ${m.width}px picture`).toBe(false)
        return
      }
      expect(m.shown, `${width}px: drawn on a ${m.width}px picture`).toBe(true)
      expect(m.left, `${width}px: in from the left edge`).toBeGreaterThan(0)
      expect(m.top, `${width}px: in from the top edge`).toBeGreaterThan(0)
      expectInCorner(m, `${width}px`)
      // Its month stays readable and inside the tile, at the site's smallest label size
      expect(m.month, `${width}px: month size`).toBe(MONTH_PX)
      expect(m.monthInside, `${width}px: month inside the tile`).toBe(true)
    })
  }

  // A phone's card is narrower than its picture on a laptop, and the badge shrinks with it
  for (const width of [320, 430, 1280]) {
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
        const t = (badge.firstElementChild as Element).getBoundingClientRect()
        return {
          width: b.width,
          shown: getComputedStyle(badge).display !== 'none',
          right: d.right - b.left,
          bottom: d.bottom - b.top,
          month: parseFloat(getComputedStyle(badge.firstElementChild as Element).fontSize),
          monthInside:
            t.left >= d.left && t.right <= d.right && t.top >= d.top && t.bottom <= d.bottom,
        }
      })

      expect(m.shown, `${width}px card: drawn on a ${m.width}px picture`).toBe(
        m.width >= SMALLEST_PICTURE,
      )
      if (!m.shown) return
      expectInCorner(m, `${width}px card`)
      expect(m.month, `${width}px card: month size`).toBe(MONTH_PX)
      expect(m.monthInside, `${width}px card: month inside the tile`).toBe(true)
    })
  }
})
