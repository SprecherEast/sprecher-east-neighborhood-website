import { beforeAll, describe, expect, it } from 'vitest'

import type { FaqCategory, ResourceCategory } from '../domain/categories'
import type { DirectoryStore } from '../domain/ports'

/*
 * The Directory storage port's contract (decision 0026 §3.2, #1862): one suite, run against every
 * store of FAQ entries and resources, so the in-memory fake behaves as the real store does on what
 * the pages rely on: only what a visitor may see, the order, and the fields as stored. No case
 * names the store it runs on. Runners: `testing/inMemoryDirectoryStore.test.ts` (the fake) and
 * `data/directoryStore.test.ts` (Payload).
 */

/** An FAQ entry to store; `hidden` is one a visitor may not see (a draft). */
export type SeedFaqEntry = {
  question: string
  order: number
  category: FaqCategory
  hidden?: boolean
}

/** A resource to store, with no portrait; `hidden` is one a visitor may not see (a draft). */
export type SeedResource = {
  title: string
  order: number
  category: ResourceCategory
  hidden?: boolean
}

/** A store under test: `seed` replaces every entry it holds with these, added in the order given. */
export type DirectoryStoreHarness = {
  seed(data: { faq?: SeedFaqEntry[]; resources?: SeedResource[] }): Promise<DirectoryStore>
}

const faqEntry = (question: string, order = 1, hidden = false): SeedFaqEntry => ({
  question,
  order,
  category: 'general',
  hidden,
})

const resource = (title: string, order = 1, hidden = false): SeedResource => ({
  title,
  order,
  category: 'other',
  hidden,
})

/** What the store lists, by question and by title, in its order. */
async function listed(store: DirectoryStore) {
  const [faq, resources] = await Promise.all([store.listFaqEntries(), store.listResources()])
  return {
    faq: faq.map(({ question }) => question),
    resources: resources.map(({ title }) => title),
  }
}

/** Runs the contract against the store `setup` gives. */
export function describeDirectoryStoreContract(
  name: string,
  setup: () => Promise<DirectoryStoreHarness>,
) {
  describe(`the Directory storage port: ${name}`, () => {
    let harness: DirectoryStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    it('leaves a draft out of both lists', async () => {
      const store = await harness.seed({
        faq: [faqEntry('Shown'), faqEntry('Draft', 1, true)],
        resources: [resource('Shown'), resource('Draft', 1, true)],
      })
      expect(await listed(store)).toEqual({ faq: ['Shown'], resources: ['Shown'] })
    })

    it('lists the lowest order first', async () => {
      const store = await harness.seed({
        faq: [faqEntry('Third', 30), faqEntry('First', 1), faqEntry('Second', 20)],
        resources: [resource('Second', 20), resource('Third', 99), resource('First', 5)],
      })
      expect(await listed(store)).toEqual({
        faq: ['First', 'Second', 'Third'],
        resources: ['First', 'Second', 'Third'],
      })
    })

    it('lists entries with the same order newest first', async () => {
      const store = await harness.seed({
        faq: [faqEntry('Added first', 5), faqEntry('Before them', 1), faqEntry('Added next', 5)],
        resources: [resource('Added first', 99), resource('Added next', 99), resource('Last', 99)],
      })
      expect(await listed(store)).toEqual({
        faq: ['Before them', 'Added next', 'Added first'],
        resources: ['Last', 'Added next', 'Added first'],
      })
    })

    it('gives empty lists when it holds nothing', async () => {
      const store = await harness.seed({})
      expect(await listed(store)).toEqual({ faq: [], resources: [] })
    })

    it('gives each entry an id of its own, as opaque text', async () => {
      const store = await harness.seed({
        faq: [faqEntry('One'), faqEntry('Two', 2)],
        resources: [resource('One'), resource('Two', 2)],
      })
      for (const list of await Promise.all([store.listFaqEntries(), store.listResources()])) {
        const ids = list.map(({ id }) => id)
        expect(ids.every((id) => typeof id === 'string' && id !== '')).toBe(true)
        expect(new Set(ids).size).toBe(ids.length)
      }
    })

    it('gives a resource with no portrait none', async () => {
      const store = await harness.seed({ resources: [resource('No photo')] })
      const [found] = await store.listResources()
      expect(found?.photo).toBeNull()
    })

    it('gives back each entry’s category as it was stored', async () => {
      const store = await harness.seed({
        faq: [
          { ...faqEntry('About events'), category: 'events' },
          { ...faqEntry('About joining', 2), category: 'membership' },
        ],
        resources: [
          { ...resource('A park'), category: 'parks' },
          { ...resource('A school', 2), category: 'childcare' },
        ],
      })
      const [faq, resources] = await Promise.all([store.listFaqEntries(), store.listResources()])
      expect(faq.map(({ category }) => category)).toEqual(['events', 'membership'])
      expect(resources.map(({ category }) => category)).toEqual(['parks', 'childcare'])
    })
  })
}
