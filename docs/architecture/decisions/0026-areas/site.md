# Decision 0026: Site pages

This file is the part of [decision 0026](../0026-architecture-model.md) for Site pages: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/site`
- **Epic:** #1911

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-13, step 3 of the Site pages epic (#1911, #1914), within the same decisions: §3.1 item 10 is done. `getPageBySlug` gives the area's own `PageDetail` (`domain/page.ts`) instead of the generated `Page`, with other areas' blocks and the archive block's post query carried as type parameters the core never reads; `toPageDetail` in `data/mappers.ts` maps the stored page, `RenderBlocks` is generic over the block union, and `server.ts` fixes `PageBlockComponents` to it. The use case no longer imports generated types or the adapter kit's `imageRef`.
- **Amended:** 2026-12-13, step 4 of the Site pages epic (#1911, #1915), within the same decisions: Site pages is on its storage port (the storage row of §3.2). `domain/ports.ts` declares `PageStore` (the page a visitor may see at a slug, and every such page for the sitemap), `PagePreviewStore` (the editor's latest edit) and `SitePagesAdapter`; `data/pages.ts` splits the visitor's query from the preview query, `data/adapter.ts` exports the one adapter value, and an in-memory fake passes the same contract suite. `server.ts` binds the store with the per-request memo and picks the preview in draft mode, so `application/getPageBySlug.ts` is gone: for this area, §3.1 items 8 and 9 are done, and items 12 and 14 are done for pages (12 is left for `getForumUrl` and `getRedirectTarget`).
- **Amended:** 2026-12-18, step 5 of the Site pages epic (#1911, #1916), within the same decisions: the header, the footer and the forum link are read through the storage port's `NavigationStore` (`domain/ports.ts`), held by one contract suite that the Payload adapter (`data/globals.ts`, now uncached and mapping to plain links) and an in-memory fake pass. `server.ts` binds it, caches each global there under its existing tag, and draws `SiteHeaderBar` and `SiteFooter` from plain props, so `ui/SiteHeader.tsx` is gone; `getForumUrl` takes the store. The Contact rule moved from `domain/nav.ts` to `ui/headerButtons.ts`. For this area, §3.1 item 15 is done, item 12 is done for `getForumUrl` (left for `getRedirectTarget`) and item 19 is done for `data/globals.ts` (left for `data/redirects.ts` and `data/documents.ts`).
