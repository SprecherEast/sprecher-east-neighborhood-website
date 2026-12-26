import { beforeAll, describe } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { PostStore } from '../domain/ports'
import { describeListing } from './contract/listing'
import { describeLookups } from './contract/lookups'
import { describeShelves } from './contract/shelves'

/*
 * The News read port's contract (decision 0026 §3.2, #1876): one suite, run against every store of
 * posts, so the in-memory fake the use-case tests rely on behaves as the real store does on what
 * matters: only posts a visitor may see, their order, paging by bookmark, the latest posts and one
 * post by its address. No case names the store it runs on; the cases are in `contract/listing.ts`
 * (visible posts only, order, paging), `contract/lookups.ts` (the latest posts, one post, the
 * sitemap and the count) and `contract/shelves.ts` (the News list and Past news, #1817). Runners: `testing/inMemoryPostStore.test.ts` (the fake) and
 * `data/postStore.test.ts` (the real store).
 */

/** A category to file posts under; its slug is `key`. */
export type SeedCategory = { key: string; title: string }

/** A post to store, its title its slug. */
export type SeedPost = {
  slug: string
  /** When it was published, or `null` for a published post stored without a date */
  publishedAt: string | null
  /** The last day it is current, `YYYY-MM-DD`, as an editor sets "Current until"; none by default */
  currentUntil?: string
  /**
   * One a visitor may not see: a draft never published, or a post published and then taken back.
   * The store keeps it the way it keeps such posts, and the contract says it never comes back.
   */
  hidden?: 'draft' | 'taken-back'
  /** Category keys */
  categories?: string[]
  /** Author names, in the order an editor set them */
  authors?: string[]
  /** Slugs of the posts it lists under "Related", in the order an editor set them */
  related?: string[]
  /**
   * For a published post: a later edit saved but not published (a draft of it). A visitor still
   * sees the published version, so a store holding only what a visitor may see ignores it.
   */
  unpublishedEdit?: { title: string }
}

export type Seeded = {
  store: PostStore
  /** The id the store gave each post, by slug (hidden ones too) */
  postIds: Record<string, ItemId>
  /** The id the store gave each category, by key */
  categoryIds: Record<string, ItemId>
  /** Takes the post at `slug` off the site, as deleting it does, between two reads */
  remove(slug: string): Promise<void>
}

/** A store under test: `seed` replaces every post and category it holds with these. */
export type PostStoreHarness = {
  seed(data: { posts: SeedPost[]; categories?: SeedCategory[] }): Promise<Seeded>
}

/** Runs the contract against the store `setup` gives. */
export function describePostStoreContract(name: string, setup: () => Promise<PostStoreHarness>) {
  describe(`the News read port: ${name}`, () => {
    let harness: PostStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    describeListing(() => harness)
    describeLookups(() => harness)
    describeShelves(() => harness)
  })
}
