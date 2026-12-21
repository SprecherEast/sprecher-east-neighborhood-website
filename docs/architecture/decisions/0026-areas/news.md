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
- **Amended:** 2026-12-19, data step 2 of the Events and News epic (#1869, #1879), within the same decisions: any owner can declare its data links, not only the shared content base: a business area lists the relation fields of other owners' content types that point at its own types in a `DATA_LINKS` list in its `cms/dataLinks.ts` (the path written once as `DATA_LINKS_FILE` in `scripts/architecture/vocabulary.mjs`), a row counting only for a type that area owns, and the scan failing on one that names another's. News declares the links to `posts` and publishes `PostReference`; Events declares the search index's and the redirect's links to `events`. §3.2 gains the "Declared data links" row, which the model copies (`scripts/architecture/ports.mjs`), and §2.3, §3.1 item 21 and §3.3 step 4 say where links are declared.
- **Amended:** 2026-12-19, step 8 of the Site pages epic (#1911, #1919), within the same decisions: News answers for its own posts when another area's redirect leads to one: `PostStore` gains `findSlug` (the slug of the post a visitor may see with an id, or `null`), held by the contract suite on the Payload adapter and the fake, and `server.ts` exports `findPostAddress`, which makes the address in `ui/postHref.ts`; News' core builds no address. §3.1 item 22 is done for News' side; the join is in the app shell.
