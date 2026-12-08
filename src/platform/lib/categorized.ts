/*
 * The categorized trait of the shared content base (decision 0026 §1.7): categories belong to no
 * business area. An area reads them through this port, never by querying their table (rule D3).
 * Pure types: the Payload adapter kit implements the store (`categoryStore.ts` there) and keeps the
 * base's declared data links beside it (`categoryLinks.ts`, rule D2), and
 * `testing/categoryStoreContract.ts` holds every store to the port.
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
