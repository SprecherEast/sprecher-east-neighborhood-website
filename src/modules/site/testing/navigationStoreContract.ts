import { beforeAll, describe, expect, it } from 'vitest'

import type { NavigationStore } from '../domain/ports'

/*
 * The navigation store's contract (decision 0026 §3.2, #1916): one suite, run against every store
 * of the header's and footer's links, so the in-memory fake behaves as the real store does on what
 * matters: links come back in the editor's order as plain `href`, `label` and `external`; a link
 * that goes nowhere (no address, or a page since deleted) is left out; a header item keeps its
 * usable submenu links, and with none it is a plain link; the footer gives its forum address as
 * stored, and `null` for none, an empty one included. No case names the store it runs on.
 * Runners: `testing/inMemoryNavigationStore.test.ts` (the fake) and `data/navigationStore.test.ts`
 * (the real store).
 */

/**
 * Where a seeded link goes: a published page by its slug, an address typed in (empty for a custom
 * link saved with none), or a page since deleted.
 */
export type SeedTarget =
  { page: string } | { address: string; newTab?: boolean } | { deletedPage: true }

/** One seeded link: its label and where it goes. */
export type SeedLink = { label: string; to: SeedTarget }

/** One seeded header item, with the submenu links an editor added under it. */
export type SeedHeaderItem = SeedLink & { subItems?: SeedLink[] }

/** What the store holds: the pages links may point at, the header's items and the footer. */
export type SeedNavigation = {
  /** Slugs of the published pages a link may name (`home` is the home page) */
  pages?: string[]
  header?: SeedHeaderItem[]
  footer?: { links?: SeedLink[]; forumAddress?: string | null }
}

/** A store under test: `seed` replaces the header and footer it holds with these. */
export type NavigationStoreHarness = { seed(navigation: SeedNavigation): Promise<NavigationStore> }

const custom = (label: string, address: string, newTab = false): SeedLink => ({
  label,
  to: { address, newTab },
})

/** Runs the contract against the stores `setup` gives. */
export function describeNavigationStoreContract(
  name: string,
  setup: () => Promise<NavigationStoreHarness>,
) {
  describe(`the navigation store: ${name}`, () => {
    let harness: NavigationStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    it('gives the header’s links in the editor’s order, as plain links', async () => {
      const store = await harness.seed({
        header: [custom('Events', '/events'), custom('City', 'https://city.example.org', true)],
      })

      expect(await store.getHeaderLinks()).toEqual([
        { href: '/events', label: 'Events', external: false },
        { href: 'https://city.example.org', label: 'City', external: true },
      ])
    })

    it('gives a link to a page that page’s address, and the home page `/`', async () => {
      const store = await harness.seed({
        pages: ['about', 'home'],
        header: [
          { label: 'About', to: { page: 'about' } },
          { label: 'Home', to: { page: 'home' } },
        ],
      })

      expect(await store.getHeaderLinks()).toEqual([
        { href: '/about', label: 'About', external: false },
        { href: '/', label: 'Home', external: false },
      ])
    })

    it('leaves out a link that goes nowhere, and keeps the rest in order', async () => {
      const store = await harness.seed({
        header: [
          custom('Events', '/events'),
          { label: 'Gone', to: { deletedPage: true } },
          custom('News', '/posts'),
        ],
        footer: { links: [{ label: 'Gone', to: { deletedPage: true } }, custom('Map', '/map')] },
      })

      expect((await store.getHeaderLinks()).map(({ label }) => label)).toEqual(['Events', 'News'])
      expect((await store.getFooter()).links.map(({ label }) => label)).toEqual(['Map'])
    })

    it('leaves out a custom link with no address, in the header, a submenu and the footer', async () => {
      const store = await harness.seed({
        header: [
          custom('Events', '/events'),
          custom('Nowhere', ''),
          {
            ...custom('Resources', '/resources'),
            subItems: [custom('Nowhere', ''), custom('Map', '/map')],
          },
        ],
        footer: { links: [custom('Nowhere', ''), custom('Map', '/map')] },
      })

      expect(await store.getHeaderLinks()).toEqual([
        { href: '/events', label: 'Events', external: false },
        {
          href: '/resources',
          label: 'Resources',
          external: false,
          children: [{ href: '/map', label: 'Map', external: false }],
        },
      ])
      expect((await store.getFooter()).links).toEqual([
        { href: '/map', label: 'Map', external: false },
      ])
    })

    it('keeps every link that goes somewhere, a Contact page included', async () => {
      const store = await harness.seed({ header: [custom('Contact', '/contact')] })

      expect(await store.getHeaderLinks()).toEqual([
        { href: '/contact', label: 'Contact', external: false },
      ])
    })

    it('keeps an item’s usable submenu links, in order, as its children', async () => {
      const store = await harness.seed({
        pages: ['utilities'],
        header: [
          {
            ...custom('Resources', '/resources'),
            subItems: [
              { label: 'Utilities', to: { page: 'utilities' } },
              { label: 'Gone', to: { deletedPage: true } },
              custom('City', 'https://city.example.org', true),
            ],
          },
        ],
      })

      expect(await store.getHeaderLinks()).toEqual([
        {
          href: '/resources',
          label: 'Resources',
          external: false,
          children: [
            { href: '/utilities', label: 'Utilities', external: false },
            { href: 'https://city.example.org', label: 'City', external: true },
          ],
        },
      ])
    })

    it('leaves an item whose submenu links all go nowhere a plain link', async () => {
      const store = await harness.seed({
        header: [
          {
            ...custom('Resources', '/resources'),
            subItems: [{ label: 'Gone', to: { deletedPage: true } }],
          },
        ],
      })

      expect(await store.getHeaderLinks()).toEqual([
        { href: '/resources', label: 'Resources', external: false },
      ])
    })

    it('gives the footer’s links and its forum address as stored', async () => {
      const store = await harness.seed({
        pages: ['about'],
        footer: {
          links: [
            { label: 'About', to: { page: 'about' } },
            custom('City', 'https://city.example.org', true),
          ],
          forumAddress: 'https://forum.example.org',
        },
      })

      expect(await store.getFooter()).toEqual({
        links: [
          { href: '/about', label: 'About', external: false },
          { href: 'https://city.example.org', label: 'City', external: true },
        ],
        forumAddress: 'https://forum.example.org',
      })
    })

    it('gives empty lists, and no forum address, for an empty header and footer', async () => {
      const store = await harness.seed({ header: [], footer: { links: [], forumAddress: null } })

      expect(await store.getHeaderLinks()).toEqual([])
      expect(await store.getFooter()).toEqual({ links: [], forumAddress: null })
    })

    it('gives no forum address, not an empty one, for a forum address left empty', async () => {
      const store = await harness.seed({ footer: { forumAddress: '' } })

      expect(await store.getFooter()).toEqual({ links: [], forumAddress: null })
    })
  })
}
