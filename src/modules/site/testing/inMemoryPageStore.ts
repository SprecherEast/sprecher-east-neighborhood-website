import type { PageDetail } from '../domain/page'
import type { PagePreviewStore, PageStore } from '../domain/ports'

/**
 * In-memory stores of pages, for tests of what reads them: a visitor's store that holds only
 * published pages, as the port promises, and the editor's preview that holds the latest edit of
 * each. The contract tests (`pageStoreContract.ts`) hold both to the real store's behavior.
 */

/** A page as the fake keeps it: its published version and its latest edit, when they differ. */
export type FakePage<Block> = {
  /** What a visitor sees, or `null` for a page never published */
  published: PageDetail<Block> | null
  /** A later edit not published yet (a draft), which only the preview shows */
  draft?: PageDetail<Block>
  /** When the published version was last edited */
  updatedAt?: string
}

/** A page with every field a test doesn't care about left empty: no hero, blocks or photos. */
export function fakePage<Block>(
  fields: Pick<PageDetail<Block>, 'slug'> & Partial<PageDetail<Block>>,
): PageDetail<Block> {
  return {
    title: fields.slug,
    hero: null,
    layout: [],
    backdrop: null,
    meta: null,
    ...fields,
  }
}

const EPOCH = '2026-01-01T00:00:00.000Z'

/** The visitor's store and the editor's preview over the same pages. */
export function inMemoryPageStores<Block>(pages: FakePage<Block>[]): {
  pages: PageStore<Block>
  preview: PagePreviewStore<Block>
} {
  const latest = ({ draft, published }: FakePage<Block>) => draft ?? published
  return {
    pages: {
      getBySlug: async (slug) =>
        pages.find((page) => page.published?.slug === slug)?.published ?? null,
      listSlugs: async () =>
        pages.flatMap(({ published, updatedAt = EPOCH }) =>
          published ? [{ slug: published.slug, updatedAt }] : [],
        ),
    },
    preview: {
      getBySlug: async (slug) => pages.map(latest).find((page) => page?.slug === slug) ?? null,
    },
  }
}
