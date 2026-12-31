import type { Page } from '@playwright/test'

import { BILL_POST_SLUG } from './alignmentSlug'
import { hydrated } from './test'

/** The seeded post with the whole-bill tab (`billPage.ts`), as the browser tests reach it */
export const BILL_POST_PATH = `/posts/${BILL_POST_SLUG}`
/** The widths the tab is measured at: two phones, a tablet and a desktop */
export const BILL_WIDTHS = [320, 390, 768, 1280]
/** The three open-and-close rows of the tab, in page order: the City's breakdown, nested in the whole bill under the City's row (#1163), then the two in the card under it */
export const BILL_ROW_TITLES = ['Your City tax breakdown', 'Why your bill may differ', 'Sources']

/** The summary row whose whole text is `title` */
export const summaryRow = (page: Page, title: string) =>
  page.locator('summary', { hasText: new RegExp(`^${title}$`) })

/** The home value box, once React holds it: a value typed before that is put back (#2179) */
export async function valueBox(page: Page) {
  const box = page.getByRole('textbox', { name: 'Enter your assessed value' })
  await hydrated(box)
  return box
}
