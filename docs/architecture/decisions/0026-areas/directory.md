# Decision 0026: Directory

This file is the part of [decision 0026](../0026-architecture-model.md) for Directory: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/directory`
- **Epic:** #1856 (with the shared code)

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-13, Directory's storage port (#1862, step 6 of #1856), within the same decisions: the FAQ and resources pages read through `DirectoryStore` (`domain/ports.ts`), which `server.ts` binds from `data/adapter.ts` with no use case between (decision 0016), so item 14 is done for this area; the Payload store and an in-memory fake pass one contract suite, and the pages list entries in the same order as before (an `order` tie newest first). Opaque ids and joining `PORTED_AREAS` follow in #1863.
