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
