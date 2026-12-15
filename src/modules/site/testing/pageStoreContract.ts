import { beforeAll, describe, expect, it } from 'vitest'

import type { AnyBlock } from '../domain/page'
import type { PagePreviewStore, PageStore } from '../domain/ports'

/*
 * The Site pages storage port's contract (decision 0026 §3.2, #1915): one suite, run against every
 * store of pages, so the in-memory fake behaves as the real store does on what matters: a visitor
 * gets only published pages, and their published version; the editor's preview gets the latest
 * edit, drafts included; and an unknown slug names nothing. No case names the store it runs on.
 * Runners: `testing/inMemoryPageStore.test.ts` (the fake) and `data/pageStore.test.ts` (the real
 * store).
 */

/**
 * A page to store. `hidden` is one a visitor may not see (a draft never published): the store keeps
 * it the way it keeps such pages, and the contract says a visitor never gets it. Every page's layout
 * is `SEEDED_LAYOUT`, because a page is published with at least one block.
 */
export type SeedPage = {
  slug: string
  title: string
  hidden?: boolean
  /** The search-engine description, when the page has one */
  description?: string
  /** A low hero's text, when the page draws one */
  heroText?: string
  /**
   * For a published page: a later edit saved but not published (a draft of it). A visitor still
   * sees the published version; the preview sees the edit.
   */
  unpublishedEdit?: { title: string }
}

/** The layout of every stored page, as a store gives it: one call to action, with no text or links. */
export const SEEDED_LAYOUT = [{ blockType: 'cta', links: [] }]

export type SeededPages = {
  pages: PageStore<AnyBlock>
  preview: PagePreviewStore<AnyBlock>
}

/** A store under test: `seed` replaces every page it holds with these. */
export type PageStoreHarness = { seed(pages: SeedPage[]): Promise<SeededPages> }

const sorted = (slugs: string[]) => [...slugs].sort()

/** Runs the contract against the stores `setup` gives. */
export function describePageStoreContract(name: string, setup: () => Promise<PageStoreHarness>) {
  describe(`the Site pages storage port: ${name}`, () => {
    let harness: PageStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    it('finds a published page by its slug, with its title, hero, layout, backdrop and meta', async () => {
      const { pages } = await harness.seed([
        { slug: 'about', title: 'About us', description: 'Who we are', heroText: 'Welcome' },
        { slug: 'plain', title: 'Plain' },
      ])

      const about = await pages.getBySlug('about')
      expect(about).toMatchObject({ slug: 'about', title: 'About us', backdrop: null })
      expect(about?.layout).toEqual(SEEDED_LAYOUT)
      expect(about?.hero).toMatchObject({ variant: 'low', body: expect.anything() })
      expect(about?.meta?.description).toBe('Who we are')
      expect(about?.meta?.title ?? null).toBeNull()
      expect(about?.meta?.image ?? null).toBeNull()

      const plain = await pages.getBySlug('plain')
      expect(plain).toMatchObject({ slug: 'plain', title: 'Plain', hero: null })
      expect(plain?.meta?.description ?? null).toBeNull()
    })

    it('never gives a visitor a page that was never published, nor lists it', async () => {
      const { pages } = await harness.seed([
        { slug: 'draft', title: 'Not yet', hidden: true },
        { slug: 'about', title: 'About us' },
      ])

      expect(await pages.getBySlug('draft')).toBeNull()
      expect((await pages.listSlugs()).map(({ slug }) => slug)).toEqual(['about'])
    })

    it('gives a visitor the published version of a page edited since, and the preview the edit', async () => {
      const { pages, preview } = await harness.seed([
        { slug: 'about', title: 'About us', unpublishedEdit: { title: 'About us, rewritten' } },
      ])

      expect(await pages.getBySlug('about')).toMatchObject({ title: 'About us' })
      expect(await preview.getBySlug('about')).toMatchObject({ title: 'About us, rewritten' })
    })

    it('shows the editor a page that was never published', async () => {
      const { preview } = await harness.seed([{ slug: 'draft', title: 'Not yet', hidden: true }])

      expect(await preview.getBySlug('draft')).toMatchObject({ slug: 'draft', title: 'Not yet' })
    })

    it('finds no page at a slug none has, for a visitor or the editor', async () => {
      const { pages, preview } = await harness.seed([{ slug: 'about', title: 'About us' }])

      expect(await pages.getBySlug('gone')).toBeNull()
      expect(await preview.getBySlug('gone')).toBeNull()
    })

    it('lists each page a visitor may see once, with its last edit', async () => {
      const { pages } = await harness.seed([
        { slug: 'about', title: 'About us' },
        { slug: 'draft', title: 'Not yet', hidden: true },
        { slug: 'join', title: 'Join', unpublishedEdit: { title: 'Join us' } },
        { slug: 'home', title: 'Home' },
      ])

      const listed = await pages.listSlugs()
      expect(sorted(listed.map(({ slug }) => slug))).toEqual(['about', 'home', 'join'])
      for (const { updatedAt } of listed) expect(Number.isNaN(Date.parse(updatedAt))).toBe(false)
    })
  })
}
