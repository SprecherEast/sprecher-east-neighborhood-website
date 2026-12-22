import type { SearchIndex } from '../domain/ports'
import type { PostSummary } from '../domain/types'

/**
 * An in-memory search index, for tests: entries in the order they were indexed, matched as the
 * port says, and held to the Payload search collection's behavior by the contract tests
 * (`contract/search.ts`).
 */

/**
 * An entry as the fake holds it: what a card shows, and its search-engine title, which a query is
 * matched in too (the index copies the title when there is none).
 */
export type FakeSearchEntry = { summary: PostSummary; metaTitle: string | null }

/** An entry with every field a test doesn't care about left empty: a post, titled by its slug. */
export function fakeSearchEntry(
  fields: Pick<PostSummary, 'id' | 'slug'> & Partial<PostSummary>,
  metaTitle: string | null = null,
): FakeSearchEntry {
  return {
    summary: {
      kind: 'post',
      title: fields.slug,
      publishedAt: null,
      categories: [],
      description: null,
      image: null,
      source: null,
      currentUntil: null,
      cancelled: false,
      ...fields,
    },
    metaTitle,
  }
}

/** Whether one of the entry's fields holds every word of `query`, in any case. */
function matches({ summary, metaTitle }: FakeSearchEntry, query: string): boolean {
  const words = query.toLowerCase().split(' ').filter(Boolean)
  const fields = [summary.title, summary.slug, metaTitle ?? summary.title, summary.description]
  return fields.some((field) => {
    const text = field?.toLowerCase() ?? ''
    return words.every((word) => text.includes(word))
  })
}

/** An index of `entries`, given in the order they were indexed. */
export function inMemorySearchIndex(entries: readonly FakeSearchEntry[]): SearchIndex {
  return {
    async find(query, limit) {
      return [...entries]
        .reverse()
        .filter((entry) => matches(entry, query))
        .slice(0, limit)
        .flatMap(({ summary }) => (summary.slug ? [summary] : []))
    },
  }
}
