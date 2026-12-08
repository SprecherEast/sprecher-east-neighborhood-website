/*
 * The categorized trait of the shared content base (decision 0026 §1.7): categories belong to no
 * business area. An area reads them through this contract, never by querying their table (rule D3),
 * and a relation field that points at them is a data link the base declares here (rule D2). Pure
 * types and one list: the Payload adapter kit implements the store (`categoryStore.ts` there), and
 * `testing/categoryStoreContract.ts` holds every store to it.
 */

/** A category, as stored: its slug and title may be empty, and each reader decides what to show. */
export type CategoryEntry = {
  id: number
  slug: string
  title: string
}

/** The categorized trait's read port: what a visitor may see of the categories. */
export type CategoryStore = {
  /** The categories with these ids, in no particular order; an id no category has is left out. */
  findByIds(ids: readonly number[]): Promise<CategoryEntry[]>

  /** The id of the category with exactly `slug`, or `null` when there is none. */
  findIdBySlug(slug: string): Promise<number | null>
}

/**
 * The data links the content base declares (rule D2): each relation field of an area's content
 * type that points at one of the base's types, by the content type's slug and the field's path. A
 * field listed here is part of the base's contract; the scan reads this list from the file's text
 * (`scripts/knowledge-map/dataLinks.mjs`), so it stays a plain literal, and a test checks each
 * field exists in the CMS config. An area adds its row when it moves onto the trait (#1776).
 */
export const DATA_LINKS = [{ from: 'events', field: 'categories', to: 'categories' }] as const
