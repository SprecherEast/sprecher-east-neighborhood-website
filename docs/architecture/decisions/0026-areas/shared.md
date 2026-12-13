# Decision 0026: Shared code and the model

This file is the part of [decision 0026](../0026-architecture-model.md) for Shared code and the model: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** the shared kernel, the design system, the app shell, Platform services, the Payload adapter kit, and the model's own rules (groups, layers, rules and how they are enforced)
- **Epic:** #1856

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-06, the owner's decisions recorded on #1709 and #1753 (#1766): the scan counts no generated or git-ignored file, so the showcase registry (item 25) is generated beside the showcase instead; `server-only` in use cases is an L3 violation tagged as a quick fix, and lint keeps client and browser code from importing a module's `application/` or `data/`, while `domain/` stays open to client code, because it is plain TypeScript with no framework and no guard to replace, and client forms validate with its schemas (this reading was confirmed by the owner on 2026-12-06, #1766); L12 covers `actions.ts`; counts are given as violations at locations.
- **Amended:** 2026-12-07, the owner's decision of 2026-12-06 recorded on #1780: the layer called "use cases" is the **application layer** (its industry-standard name), the folder `application/` in each area; each file in it is still a use case named for what it does. A rename only: rule IDs keep their numbers and the core is still domain, application and the shared kernel.
- **Amended:** 2026-12-09, the owner's decision of 2026-12-08 to switch the boundary lint on across the whole site before more refactoring (#1820): the import rules G6, G7, G9, G10, L1, L3, L4, L6, L10 and L12 become **B**, enforced in every area with a tracked baseline of today's breaks that may only shrink (2.4, lint side); L10 now covers server components reading `data/`, as written; L1 refuses Node built-ins. The exact ratchet of 2.4 stays a later step.
- **Amended:** 2026-12-10, from the Events and categories review (#1818, #1826), within the same decisions: a port carries no Payload result shape or storage-generated id either, so the kernel's paging results (`FeedPage`, `FeedMore`) use the site's own names and ids cross ports as the kernel's opaque `ItemId`; §3.2 says so.
- **Amended:** 2026-12-10, from the Events and categories review (#1818, #1827), within the same decisions: the core holds no page address, screen prop, visible wording or clock read either, so a use case takes `today` as an argument from the composition root and answers in the area's own types, and `ui/` makes the links, labels and props; §3.2 says so.
- **Amended:** 2026-12-12, step 2 of the Port epic (#1856, #1858), within the same decisions: the Per-request memo adapter is built in Platform services (`src/platform/service/requestMemo.ts`) and Events' `server.ts` uses it in place of React's `cache`; News, Site pages and Roadmap move their `cache` calls to their own `server.ts` with it; §3.2 says how.
- **Amended:** 2026-12-12 (#1955), no rule or decision changed: the live violation counts leave the record for the generated catalog, so section 2's last column says what the scan counts and section 3.1 says what and where, with progress as a status, and refactoring pull requests stop editing the same lines.
- **Amended:** 2026-12-12, the permission rules and the viewer are built in the kernel (#1857, within the decisions of 1.8): `permissions.ts` and `viewer.ts` hold what each role may do, the adapter kit's role checks answer through them, and the design system and Accounts no longer import the adapter kit for a role check; §3.2 says so.
