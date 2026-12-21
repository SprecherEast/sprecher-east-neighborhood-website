import { beforeAll, describe, expect, it } from 'vitest'

import { getRedirectTarget } from '../application/getRedirectTarget'
import type { ItemAddresses, RedirectStore } from '../domain/ports'
import type { LinkedItem, LinkedItemType } from '../domain/redirect'
import {
  ABOUT_ADDRESS,
  ABOUT_SLUG,
  OFF_SITE_ADDRESS,
  OLD_ADDRESS,
  TYPED_ADDRESS,
  UNMATCHED_ADDRESS,
  UNSAFE_SLUGS,
} from './redirectFixtures'

/*
 * The redirect store's contract (decision 0026 §3.2, #1917): one suite, run against every store
 * of redirects and of the addresses their items are published at, so the in-memory fake behaves
 * as the real store does on what matters: a redirect goes by the editor's choice, an address or an
 * item; an item answers with the address a visitor may see, and with none for a draft, a deleted
 * item or a slug that isn't one safe part of an address; a renamed item's earlier addresses lead
 * to it. Where a visitor lands is read through the use case, as a page follows a redirect. No case
 * names the store it runs on. Runners: `testing/inMemoryRedirectStore.test.ts` (the fake) and
 * `data/redirectStore.test.ts` (the real store).
 */

/** An item a redirect may lead to, as the store holds it. */
export type SeedItem = {
  type: LinkedItemType
  /** The slug it is at now; one that isn't one safe part of an address is kept as stored */
  slug: string
  /** Its earlier slugs, oldest first: it was published at the first and renamed through each */
  renamedFrom?: string[]
  /** `draft`: never published; `deleted`: published, then deleted once the redirects are saved */
  state?: 'published' | 'draft' | 'deleted'
}

/** Where a seeded redirect leads: an address typed in, or a seeded item by its name. */
export type SeedDestination = { address: string } | { item: string }

/**
 * A seeded redirect: the editor's choice (`to`; none for a redirect that leads nowhere), and what
 * the other field still holds from an earlier choice (`leftover`), as the admin form keeps it.
 */
export type SeedRedirect = { from: string; to?: SeedDestination; leftover?: SeedDestination }

/** What the store holds: items by name, then the redirects saved after them. */
export type SeedRedirects = { items?: Record<string, SeedItem>; redirects?: SeedRedirect[] }

/** The stores under test, and the item each seeded name stands for. */
export type SeededRedirects = {
  redirects: RedirectStore
  itemAddresses: ItemAddresses
  itemOf(name: string): LinkedItem
}

/** A store under test: `seed` replaces the items and redirects it holds with these. */
export type RedirectStoreHarness = { seed(state: SeedRedirects): Promise<SeededRedirects> }

/** What a runner throws for a seeded name it doesn't hold. */
export const notSeeded = (name: string): Error => new Error(`No item named ${name} was seeded.`)

const post = (slug: string, renamedFrom?: string[]): SeedItem => ({
  type: 'post',
  slug,
  renamedFrom,
})

/** Runs the contract against the stores `setup` gives. */
export function describeRedirectStoreContract(
  name: string,
  setup: () => Promise<RedirectStoreHarness>,
) {
  describe(`the redirect store: ${name}`, () => {
    let harness: RedirectStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    /** Where a visitor asking for `address` lands, through the use case. */
    const landing = ({ redirects, itemAddresses }: SeededRedirects, address: string) =>
      getRedirectTarget(redirects, itemAddresses, address)

    it('gives nothing where no redirect starts', async () => {
      const store = await harness.seed({
        redirects: [{ from: OLD_ADDRESS, to: { address: TYPED_ADDRESS } }],
      })

      expect(await store.redirects.findFrom(UNMATCHED_ADDRESS)).toBeNull()
    })

    it('leads to the address an editor typed, on the site or off it', async () => {
      const store = await harness.seed({
        redirects: [
          { from: OLD_ADDRESS, to: { address: TYPED_ADDRESS } },
          { from: '/away', to: { address: OFF_SITE_ADDRESS } },
        ],
      })

      expect(await store.redirects.findFrom(OLD_ADDRESS)).toEqual({
        kind: 'address',
        address: TYPED_ADDRESS,
      })
      expect(await landing(store, '/away')).toBe(OFF_SITE_ADDRESS)
    })

    it('leads to an item at its address, and the home page at `/`', async () => {
      const store = await harness.seed({
        items: {
          about: { type: 'page', slug: ABOUT_SLUG },
          home: { type: 'page', slug: 'home' },
          news: post('park-cleanup'),
          party: { type: 'event', slug: 'block-party' },
        },
        redirects: [
          { from: '/a', to: { item: 'about' } },
          { from: '/b', to: { item: 'home' } },
          { from: '/c', to: { item: 'news' } },
          { from: '/d', to: { item: 'party' } },
        ],
      })

      expect(await store.redirects.findFrom('/a')).toEqual({
        kind: 'item',
        item: store.itemOf('about'),
      })
      expect(await store.itemAddresses.addressOf(store.itemOf('about'))).toBe(ABOUT_ADDRESS)
      expect(await landing(store, '/b')).toBe('/')
      expect(await landing(store, '/c')).toBe('/posts/park-cleanup')
      expect(await landing(store, '/d')).toBe('/events/block-party')
    })

    it('gives no address for a draft or a deleted item, so a redirect reveals neither', async () => {
      const store = await harness.seed({
        items: {
          soon: { type: 'page', slug: 'soon', state: 'draft' },
          gone: { ...post('gone'), state: 'deleted' },
        },
        redirects: [
          { from: '/a', to: { item: 'soon' } },
          { from: '/b', to: { item: 'gone' } },
        ],
      })

      expect(await store.itemAddresses.addressOf(store.itemOf('soon'))).toBeNull()
      expect(await store.itemAddresses.addressOf(store.itemOf('gone'))).toBeNull()
      expect(await landing(store, '/a')).toBeNull()
      expect(await landing(store, '/b')).toBeNull()
    })

    it('goes by the editor’s choice, whatever the other field still holds', async () => {
      const store = await harness.seed({
        items: { news: post('park-cleanup') },
        redirects: [
          { from: '/typed', to: { address: TYPED_ADDRESS }, leftover: { item: 'news' } },
          {
            from: '/linked',
            to: { item: 'news' },
            leftover: { address: 'https://example.org/stale' },
          },
        ],
      })

      expect(await landing(store, '/typed')).toBe(TYPED_ADDRESS)
      expect(await landing(store, '/linked')).toBe('/posts/park-cleanup')
    })

    it('leads nowhere from a redirect with neither an address nor an item', async () => {
      const store = await harness.seed({ redirects: [{ from: OLD_ADDRESS }] })

      expect(await store.redirects.findFrom(OLD_ADDRESS)).toBeNull()
    })

    it('never leads back to the address asked for', async () => {
      const store = await harness.seed({
        items: { ok: post('ok') },
        redirects: [{ from: '/posts/ok', to: { item: 'ok' } }],
      })

      expect(await landing(store, '/posts/ok')).toBeNull()
    })

    it.each(UNSAFE_SLUGS)(
      'gives no address for an item whose slug %j is not one safe part of an address',
      async (slug) => {
        const store = await harness.seed({
          items: { odd: { type: 'page', slug } },
          redirects: [{ from: OLD_ADDRESS, to: { item: 'odd' } }],
        })

        expect(await store.itemAddresses.addressOf(store.itemOf('odd'))).toBeNull()
        expect(await landing(store, OLD_ADDRESS)).toBeNull()
      },
    )

    it('sends a renamed item’s earlier address to it', async () => {
      const store = await harness.seed({ items: { news: post('two', ['one']) } })

      expect(await landing(store, '/posts/one')).toBe('/posts/two')
    })

    it('sends every earlier address to an item renamed three times', async () => {
      const store = await harness.seed({ items: { news: post('four', ['one', 'two', 'three']) } })

      for (const earlier of ['one', 'two', 'three']) {
        expect(await landing(store, `/posts/${earlier}`)).toBe('/posts/four')
      }
    })

    it('follows no redirect from the address an item is renamed back to', async () => {
      const store = await harness.seed({ items: { news: post('one', ['one', 'two', 'three']) } })

      expect(await store.redirects.findFrom('/posts/one')).toBeNull()
      expect(await landing(store, '/posts/two')).toBe('/posts/one')
      expect(await landing(store, '/posts/three')).toBe('/posts/one')
    })

    it('sends a renamed event’s earlier address to it', async () => {
      const store = await harness.seed({
        items: { party: { type: 'event', slug: 'block-party-2', renamedFrom: ['block-party'] } },
      })

      expect(await landing(store, '/events/block-party')).toBe('/events/block-party-2')
    })
  })
}
