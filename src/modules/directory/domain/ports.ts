import type { FaqEntry, ResourceSummary } from './types'

/*
 * The Directory storage port (decision 0026 §3.2, #1862): what the FAQ and resources pages read, in
 * the area's own words. The area has no use cases, because both reads are plain lists (decision
 * 0016), so `server.ts` hands the store's two methods to the pages. The contract tests
 * (`testing/directoryStoreContract.ts`) hold every store to it.
 *
 * What the port promises:
 * - A store lists only what a visitor may see: published entries, never a draft.
 * - Each list runs lowest `order` first, and entries with the same `order` newest first (the one
 *   added last comes first), so the order is total. That is the order the pages have always shown.
 * - No Payload word crosses the port (collection name, `where`, `sort`, `depth`, `_status`).
 */
export type DirectoryStore = {
  /** Every FAQ entry a visitor may see, lowest `order` first. */
  listFaqEntries(): Promise<FaqEntry[]>

  /** Every resource a visitor may see, lowest `order` first. */
  listResources(): Promise<ResourceSummary[]>
}

/**
 * What a storage adapter offers the composition root (rule L12): `data/adapter.ts` exports exactly
 * one value of this type, and nothing else.
 */
export type DirectoryAdapter = { directory: DirectoryStore }
