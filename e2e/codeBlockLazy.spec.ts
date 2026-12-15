import type { Page } from '@playwright/test'

import { CODE_POST_SLUG } from './support/alignmentSlug'
import { BILL_POST_PATH } from './support/billRows'
import { expect, test } from './support/test'

// The code block's highlighter is a lazy part (#2038, decision 0028): a page fetches it only when it
// shows a code block. The bill post stands in for the 2027 budget post (fact tabs, the estimator,
// charts, no code block); the code post has one, between two paragraphs.

const CODE_POST_PATH = `/posts/${CODE_POST_SLUG}`
const CODE_LINE = 'console.log(greeting)'
const TEXT_BELOW = 'Some text under the code.'
// A theme name in the highlighter's own code (`prism-react-renderer`); minifying keeps it, and no
// other script on the site has it
const HIGHLIGHTER = 'duotoneDark'
// Long enough to measure the block before the highlighter arrives, as on a slow phone network
const HOLD_MS = 3_000

/** The text of every script the page fetches until the network is quiet */
async function scriptsOnLoad(page: Page, path: string) {
  const bodies: Promise<string>[] = []
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') {
      bodies.push(response.text().catch(() => ''))
    }
  })
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  return Promise.all(bodies)
}

/** Holds the highlighter's chunk back; the answer says whether the page asked for it */
async function holdHighlighter(page: Page) {
  const state = { held: false }
  await page.route('**/_next/static/chunks/*.js', async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    if (body.includes(HIGHLIGHTER)) {
      state.held = true
      await new Promise((resolve) => setTimeout(resolve, HOLD_MS))
    }
    await route.fulfill({ response, body })
  })
  return state
}

/** Where the code block and the text under it sit */
async function layout(page: Page) {
  const code = page.locator('pre').filter({ hasText: CODE_LINE })
  const below = page.getByText(TEXT_BELOW)
  return { code: await code.boundingBox(), below: await below.boundingBox() }
}

test('a post with no code block never fetches the highlighter', async ({ page }) => {
  const scripts = await scriptsOnLoad(page, BILL_POST_PATH)

  expect(scripts.length, 'the page loaded its scripts').toBeGreaterThan(0)
  expect(scripts.some((body) => body.includes(HIGHLIGHTER))).toBe(false)
})

test('a post with a code block fetches it, shows the code highlighted, and copies it', async ({
  page,
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const scripts = await scriptsOnLoad(page, CODE_POST_PATH)

  expect(scripts.some((body) => body.includes(HIGHLIGHTER))).toBe(true)
  const code = page.locator('pre').filter({ hasText: CODE_LINE })
  await expect(code.locator('.token').first()).toBeVisible()

  await code.getByRole('button', { name: 'Copy' }).click()
  await expect(code.getByRole('button', { name: 'Copied!' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `const greeting = "Hello, neighbor"\n\n${CODE_LINE}`,
  )
})

test('on a fresh load, the code and the text under it stay put while the highlighter arrives', async ({
  page,
}) => {
  const highlighter = await holdHighlighter(page)
  await page.goto(CODE_POST_PATH, { waitUntil: 'domcontentloaded' })

  // The server drew the code highlighted, so it reads right before any script runs
  const code = page.locator('pre').filter({ hasText: CODE_LINE })
  await expect(code.locator('.token').first()).toBeVisible()
  const before = await layout(page)

  await page.waitForLoadState('networkidle')
  expect(highlighter.held, 'the highlighter was fetched').toBe(true)
  const after = await layout(page)

  expect(after.code?.height).toBe(before.code?.height)
  expect(after.below?.y).toBe(before.below?.y)
})

test('on a move from another page, the plain code holds the room the highlighted code takes and copies', async ({
  page,
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const highlighter = await holdHighlighter(page)
  await page.goto('/posts')
  await page.waitForLoadState('networkidle')
  expect(highlighter.held, 'the posts list does not fetch the highlighter').toBe(false)

  await page.getByRole('link', { name: 'Code check' }).first().click()
  await page.waitForURL(`**${CODE_POST_PATH}`)

  // The placeholder: the same code, plain, while the highlighter is still on its way
  const code = page.locator('pre').filter({ hasText: CODE_LINE })
  await expect(code).toBeVisible()
  await expect(code.locator('.token')).toHaveCount(0)
  const before = await layout(page)

  // Copying works before the highlighter arrives: the button is outside the part that waits for it
  await code.getByRole('button', { name: 'Copy' }).click()
  await expect(code.getByRole('button', { name: 'Copied!' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `const greeting = "Hello, neighbor"\n\n${CODE_LINE}`,
  )
  await expect(code.locator('.token'), 'still plain when copied').toHaveCount(0)

  await expect(code.locator('.token').first()).toBeVisible()
  expect(highlighter.held, 'the highlighter was fetched').toBe(true)
  const after = await layout(page)

  expect(after.code?.height).toBe(before.code?.height)
  expect(after.below?.y).toBe(before.below?.y)
})
