# Decision 0026: Roadmap

This file is the part of [decision 0026](../0026-architecture-model.md) for Roadmap: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/roadmap`
- **Epic:** #1905

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-12, Roadmap's plan source port (#1910, step 2 of #1905), within the same decisions: Roadmap's use cases read the plan through `PlanSource`, bound in `server.ts` with the per-request memo, the clock and the build-phase choice; the area joins `PORTED_AREAS`; items 8 and 11 follow, and two wording slips left by #1907 are fixed.
