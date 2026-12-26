import { beforeAll, describe, expect, it } from 'vitest'

import type { SearchIndex } from '../../domain/ports'
import type { PostKind } from '../../domain/types'
import { slugs } from './fixtures'

/*
 * The search index's contract (decision 0026 §3.2, #1877): one suite, run against every index, so
 * the in-memory fake behaves as the Payload search collection does on what the search page shows.
 * No case names the index it runs on. Runners: `testing/inMemorySearchIndex.test.ts` (the fake)
 * and `data/searchIndex.test.ts` (the real index).
 */

/** An entry to index: a post or an event, as the index copies it. */
export type SeedEntry = {
  kind: PostKind
  /** `null` for an entry copied without a slug, which has no page to link to */
  slug: string | null
  title: string
  /** The search-engine title; the index falls back to the title without one */
  metaTitle?: string
  /** The search-engine description */
  description?: string
  /** An event called off (#471); posts are never cancelled */
  cancelled?: boolean
}

/** An index under test: `seed` replaces every entry it holds with these, indexed in this order. */
export type SearchIndexHarness = {
  seed(entries: SeedEntry[]): Promise<SearchIndex>
}

/** Every case runs with this limit, larger than any seed, unless it is about the limit. */
const ROOMY = 50

/** Runs the contract against the index `setup` gives. */
export function describeSearchIndexContract(
  name: string,
  setup: () => Promise<SearchIndexHarness>,
) {
  describe(`the search index: ${name}`, () => {
    let harness: SearchIndexHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    const ENTRIES: SeedEntry[] = [
      { kind: 'post', slug: 'leaf-pickup', title: 'Leaf pickup starts Monday' },
      {
        kind: 'event',
        slug: 'park-cleanup',
        title: 'Saturday work day',
        description: 'Bring gloves to the park cleanup.',
      },
      {
        kind: 'post',
        slug: 'budget-2027',
        title: 'City budget',
        metaTitle: 'Council adopts budget',
      },
      { kind: 'event', slug: 'council-meeting', title: 'Neighborhood meeting', cancelled: true },
    ]
    // The index's order: the entry indexed last comes first
    const ALL = ['council-meeting', 'budget-2027', 'park-cleanup', 'leaf-pickup']

    it('lists every entry for an empty query, the one indexed last first', async () => {
      const index = await harness.seed(ENTRIES)

      expect(slugs(await index.find('', ROOMY))).toEqual(ALL)
    })

    it('finds the query in the title, slug, search-engine title or description', async () => {
      const index = await harness.seed(ENTRIES)

      expect(slugs(await index.find('pickup', ROOMY))).toEqual(['leaf-pickup'])
      expect(slugs(await index.find('2027', ROOMY))).toEqual(['budget-2027'])
      expect(slugs(await index.find('adopts', ROOMY))).toEqual(['budget-2027'])
      expect(slugs(await index.find('gloves', ROOMY))).toEqual(['park-cleanup'])
      // In one entry's slug and another's search-engine title: both, in the index's order
      expect(slugs(await index.find('council', ROOMY))).toEqual(['council-meeting', 'budget-2027'])
      expect(slugs(await index.find('nothing-matches', ROOMY))).toEqual([])
    })

    it('ignores case, and matches every word of the query in any order', async () => {
      const index = await harness.seed(ENTRIES)

      expect(slugs(await index.find('LEAF', ROOMY))).toEqual(['leaf-pickup'])
      expect(slugs(await index.find('monday leaf', ROOMY))).toEqual(['leaf-pickup'])
      // Words found only in different entries match none
      expect(slugs(await index.find('leaf council', ROOMY))).toEqual([])
    })

    it('gives at most `limit` entries, in the same order', async () => {
      const index = await harness.seed(ENTRIES)

      expect(slugs(await index.find('', 2))).toEqual(ALL.slice(0, 2))
    })

    it('says which entries are posts and which events, and marks a cancelled event', async () => {
      const index = await harness.seed(ENTRIES)
      const found = await index.find('', ROOMY)
      const bySlug = Object.fromEntries(found.map((entry) => [entry.slug, entry]))

      expect(bySlug['leaf-pickup']).toMatchObject({
        kind: 'post',
        title: 'Leaf pickup starts Monday',
        cancelled: false,
      })
      expect(bySlug['park-cleanup']).toMatchObject({
        kind: 'event',
        description: 'Bring gloves to the park cleanup.',
        cancelled: false,
      })
      expect(bySlug['council-meeting']).toMatchObject({ kind: 'event', cancelled: true })
      // An entry keeps no date, and search lists every post whatever its day (#1817)
      for (const entry of found)
        expect(entry).toMatchObject({ publishedAt: null, currentUntil: null })
    })

    it('leaves out an entry with no slug, which has no page to link to', async () => {
      const index = await harness.seed([
        { kind: 'post', slug: 'leaf-pickup', title: 'Leaf pickup' },
        { kind: 'post', slug: null, title: 'Leaf drop-off' },
      ])

      expect(slugs(await index.find('leaf', ROOMY))).toEqual(['leaf-pickup'])
    })
  })
}
