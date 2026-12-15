# Decision 0026: News

This file is the part of [decision 0026](../0026-architecture-model.md) for News: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/news`, and the suggestion contract Events and News share
- **Epic:** #1869

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-10, from the Events and News epic for AI agent access (#1869, #1870), within the same decisions: the Suggestion intake port is declared once in the shared kernel (`src/platform/lib/suggestions.ts`), not in each area, because Events and News each bind the same contract; it has no caller yet, so no count changes; §3.2 says how.
- **Amended:** 2026-12-15, step 1 of the News reads track (#1869, #1875), within the same decisions: News's own types carry the kernel's opaque `ItemId`, translated at the edge by the mappers and `data/filters.ts`, and a summary says what it is (`kind`) instead of carrying a page address; `ui/postHref.ts` and `ui/searchHref.ts` make the addresses, as §3.2 says and Events did (#1826, #1827). No rule or table of the record changes; the read port is the next step (#1876).
- **Amended:** 2026-12-15, step 2 of the News reads track (#1869, #1876), within the same decisions: News has its read port (`PostStore` and `PostPreviewStore` in `src/modules/news/domain/ports.ts`), one contract suite run on the Payload adapter and an in-memory fake, use cases that take the store and import nothing from `data/`, Next.js, React or `server-only`, and `data/adapter.ts` as the one adapter value `server.ts` and `actions.ts` bind, with draft mode and the per-request memo at the edge, as §3.2 says and Events did (#1777); items 8, 9 and 12 are cleared for News and item 14 keeps only search and "top issues", which join the adapter next (#1877). The paging that the News and Events fakes share became one test helper in Platform services, `inMemoryFeed` (`src/platform/lib/testing/inMemoryFeed.ts`). No rule or table of the record changes.
