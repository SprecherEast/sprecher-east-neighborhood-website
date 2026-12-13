# Decision 0026: Email verification

This file is the part of [decision 0026](../0026-architecture-model.md) for Email verification: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/verification`
- **Epic:** #1885

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-12, step 1 of the Email verification epic (#1885, #1887), within the same decisions: its storage port is built (`ConfirmationStore`, one read for now) with a Payload store and a fake held to one contract suite, bound in `server.ts`; the confirm page's use case no longer imports `server-only` or `data/`, so L3 and L4 count 1 fewer each, and lint holds the area with no baseline entry.
